/*
  The HTTP API. Used three ways: by `npm start`, and inside Vite's dev and preview servers.

  GET  /api/state                     what this person may see
  POST /api/actions/<name>            make a change (see actions.ts)
  POST /api/auth/request, verify      one-time code sign in
  POST /api/auth/demo, logout         demo shortcut, sign out
  GET  /api/card/<token>              public emergency page, logged
  POST /api/leads                     public joining request
  GET  /api/documents/<id>/file       an uploaded file
  GET  /api/export                    the family's data
  POST /api/read-document             read a prescription or receipt (documents.ts)
  POST /api/demo/check, demo/reset    prototype controls
*/
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { FAMILY_ROLES, type Role } from "../src/data/rules.ts";
import { ELDERS, TODAY } from "../src/data/seed.ts";
import type { CheckState, ElderId } from "../src/data/types.ts";
import { ACTIONS, documentFile, setDemoCheck, type User } from "./actions.ts";
import { sha, USERS, type Store } from "./db.ts";
import { readDocument, type ReaderConfig } from "./documents.ts";
import { checkSource, cookie, Failure, limit, oneOf, readJson, send, text } from "./http.ts";
import { medicinesFor, stateFor } from "./state.ts";

export interface ApiOptions {
  store: Store;
  reader: ReaderConfig;
  /** Shows sign-in codes on screen and offers the prototype controls. Never on for real use. */
  demo: boolean;
}

const COOKIE = "sh_session";
const MINUTE = 60_000;
/** NFR-15: staff are signed out after 30 minutes idle. Families stay for a week. */
const idleLimit = (role: Role) => (FAMILY_ROLES.includes(role) ? 7 * 24 * 60 * MINUTE : 30 * MINUTE);

/** The demo day is fixed; its time of day follows the chosen morning-call situation. */
const CLOCK: Record<CheckState, string> = { received: "09:14", waiting: "08:20", missed: "09:46", unknown: "09:30" };
const nowOf = (store: Store) => `${TODAY}T${CLOCK[store.setting<CheckState>("check")]}`;

function sessionUser(store: Store, req: IncomingMessage): User | null {
  const token = cookie(req, COOKIE);
  if (!token) return null;
  const row = store.one<User & { seen_at: number }>(
    "SELECT u.id, u.name, u.role, u.title, s.seen_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
    sha(token),
  );
  if (!row) return null;
  if (Date.now() - row.seen_at > idleLimit(row.role)) {
    store.run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
    return null;
  }
  store.run("UPDATE sessions SET seen_at = ? WHERE token_hash = ?", Date.now(), sha(token));
  return { id: row.id, name: row.name, role: row.role, title: row.title };
}

function signIn(store: Store, req: IncomingMessage, res: ServerResponse, userId: string) {
  const old = cookie(req, COOKIE);
  if (old) store.run("DELETE FROM sessions WHERE token_hash = ?", sha(old));
  const token = randomBytes(32).toString("base64url");
  store.run("INSERT INTO sessions (token_hash, user_id, created_at, seen_at) VALUES (?,?,?,?)", sha(token), userId, Date.now(), Date.now());
  const user = store.one<User>("SELECT id, name, role, title FROM users WHERE id = ?", userId)!;
  store.audit(nowOf(store), user.name, "Signed in");
  send(res, 200, { user: { ...user }, state: stateFor(store, user.role) }, { "Set-Cookie": `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/` });
}

function emergencyPage(store: Store, token: string) {
  const versions = store.setting<Record<ElderId, number>>("cardVersion");
  const given = Buffer.from(token);
  for (const elder of ["amma", "abba"] as const) {
    const real = Buffer.from(store.cardToken(elder, versions[elder]));
    if (given.length !== real.length || !timingSafeEqual(given, real)) continue;
    // FR-33: every view is recorded and the family is told.
    const at = nowOf(store);
    const place = "Opened in a web browser (this prototype)";
    if (!store.one("SELECT 1 FROM card_views WHERE elder = ? AND at = ? AND place = ?", elder, at, place)) {
      store.run("INSERT INTO card_views (elder, at, place) VALUES (?,?,?)", elder, at, place);
      store.audit(at, "Public", `Opened ${ELDERS[elder].name}'s emergency page`);
    }
    return { valid: true, elder, medicines: medicinesFor(store, elder).map((m) => ({ name: m.name, timing: m.timing })) };
  }
  // Revoked and made-up codes get the same answer, which reveals nothing about anyone.
  return { valid: false };
}

export function createApi({ store, reader, demo }: ApiOptions) {
  async function route(req: IncomingMessage, res: ServerResponse, path: string) {
    checkSource(req);
    const from = req.socket.remoteAddress ?? "";
    const user = sessionUser(store, req);
    const need = (...roles: Role[]) => {
      if (!user) throw new Failure(401, "Please sign in.");
      if (roles.length && !roles.includes(user.role)) throw new Failure(403, "Your account is not allowed to do this.");
      return user;
    };
    const fresh = () => send(res, 200, { user, state: stateFor(store, user?.role ?? null), now: nowOf(store), demo });

    if (req.method === "GET") {
      if (path === "/state") return fresh();
      if (path.startsWith("/card/")) {
        limit(`card:${from}`, 30);
        res.setHeader("X-Robots-Tag", "noindex");
        return send(res, 200, emergencyPage(store, path.slice(6)));
      }
      const file = /^\/documents\/(\d+)\/file$/.exec(path);
      if (file) {
        const who = need("owner", "member", "carer", "lead");
        const { body, mime } = documentFile(store, Number(file[1]));
        store.audit(nowOf(store), who.name, "Opened a health document");
        res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
        return res.end(body);
      }
      if (path === "/export") {
        need("owner");
        const state = stateFor(store, "owner");
        return send(res, 200, { sample: true, careItems: state.items, ledger: state.ledger, questions: state.questions, medicines: state.medicines });
      }
      // The link on a card, for the prototype controls only.
      if (path === "/demo/card" && demo) return send(res, 200, { token: store.cardToken("amma", store.setting<Record<ElderId, number>>("cardVersion").amma) });
      throw new Failure(404, "Not found.");
    }

    if (req.method !== "POST") throw new Failure(405, "Not allowed.");

    if (path === "/read-document") {
      const who = need("owner", "member", "carer");
      limit(`read:${who.id}`, 10);
      const input = await readJson(req, 9 * 1024 * 1024);
      return send(res, 200, await readDocument(reader, input));
    }

    const input = await readJson(req, path === "/actions/document.add" ? 9 * 1024 * 1024 : 1024 * 1024);

    if (path === "/auth/request") {
      limit(`code:${from}`, 10);
      const contact = text(input.contact, 120, "Enter the email or phone number on your account.").toLowerCase();
      const account = store.one<{ id: string }>("SELECT id FROM users WHERE contact = ?", contact);
      let demoCode: string | undefined;
      if (account) {
        const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
        store.run(
          "INSERT INTO login_codes (user_id, code_hash, expires_at, attempts) VALUES (?,?,?,0) ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0",
          account.id, sha(code), Date.now() + 10 * MINUTE,
        );
        // There is no email or SMS service. The code goes to the server window, and in demo mode to the screen.
        console.log(`[sign-in] code for ${contact}: ${code}`);
        if (demo) demoCode = code;
      }
      // The same answer either way, so nobody can find out who has an account.
      return send(res, 200, { sent: true, demoCode });
    }

    if (path === "/auth/verify") {
      limit(`verify:${from}`, 20);
      const contact = text(input.contact, 120).toLowerCase();
      const code = text(input.code, 6);
      const row = store.one<{ user_id: string; code_hash: string; expires_at: number; attempts: number }>(
        "SELECT c.* FROM login_codes c JOIN users u ON u.id = c.user_id WHERE u.contact = ?",
        contact,
      );
      const wrong = new Failure(401, "That code is not right, or it has expired.");
      if (!row || row.expires_at < Date.now() || row.attempts >= 5) throw wrong;
      if (sha(code) !== row.code_hash) {
        store.run("UPDATE login_codes SET attempts = attempts + 1 WHERE user_id = ?", row.user_id);
        throw wrong;
      }
      store.run("DELETE FROM login_codes WHERE user_id = ?", row.user_id);
      return signIn(store, req, res, row.user_id);
    }

    if (path === "/auth/demo") {
      if (!demo) throw new Failure(404, "Not found.");
      return signIn(store, req, res, oneOf(input.user, USERS.map((u) => u.id)));
    }

    if (path === "/auth/logout") {
      const token = cookie(req, COOKIE);
      if (token) store.run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
      return send(res, 200, { user: null, state: stateFor(store, null), now: nowOf(store), demo }, { "Set-Cookie": `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
    }

    if (path === "/leads") {
      limit(`lead:${from}`, 5);
      const email = text(input.email, 120, "Enter an email address like name@example.com.");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Failure(400, "Enter an email address like name@example.com.");
      const lead = {
        at: nowOf(store),
        name: text(input.name, 80, "Enter your name."),
        email,
        city: text(input.city, 40),
        who: text(input.who, 40),
        area: text(input.area, 80, "Enter the area your parents live in."),
        plan: text(input.plan, 20),
        notes: text(input.notes, 1000),
      };
      store.run("INSERT INTO leads (data) VALUES (?)", JSON.stringify(lead));
      return send(res, 200, { sent: true });
    }

    if (path === "/demo/check" || path === "/demo/reset") {
      if (!demo) throw new Failure(404, "Not found.");
      if (path === "/demo/check") store.transaction(() => setDemoCheck(store, input.check));
      else store.reset();
      return fresh();
    }

    const name = path.startsWith("/actions/") ? path.slice(9) : "";
    if (!Object.hasOwn(ACTIONS, name)) throw new Failure(404, "Not found.");
    const action = ACTIONS[name];
    const who = need(...action.roles);
    store.transaction(() => action.run({ store, user: who, now: nowOf(store) }, input));
    return fresh();
  }

  /** Connect-style middleware: anything outside /api is passed on. */
  return function api(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/")) return next();
    route(req, res, url.pathname.slice(4)).catch((error: unknown) => {
      if (res.headersSent) return res.end();
      if (error instanceof Failure) return send(res, error.status, { error: error.message });
      // Never log request bodies: they can hold health details (NFR-16).
      console.error("[api]", (error as Error).message);
      send(res, 500, { error: "Something went wrong on the server." });
    });
  };
}
