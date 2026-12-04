/*
  The HTTP API. Used three ways: by `npm start`, and inside Vite's dev and preview servers.

  GET  /api/state                     what this person may see of the family they have open
  POST /api/family/select             open another family this person may open
  POST /api/actions/<name>            make a change (see actions.ts)
  POST /api/auth/request, verify      one-time code sign in (the code is emailed)
  POST /api/auth/logout               sign out
  GET  /api/card/<token>              public emergency page, logged
  POST /api/leads                     public joining request
  GET  /api/documents/<id>/file       an uploaded file
  GET  /api/export                    the family's data
  POST /api/read-document             read a prescription or receipt (documents.ts)
  Demo mode only:
  POST /api/auth/demo                 sign in as a sample person
  POST /api/demo/check, demo/reset    prototype controls
*/
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { FAMILY_ROLES, type Role } from "../src/data/rules.ts";
import { TODAY } from "../src/data/seed.ts";
import type { CheckState, ElderId } from "../src/data/types.ts";
import { ACTIONS, documentFile, OFFICE_ACTIONS, setDemoCheck, type User } from "./actions.ts";
import { sha, USERS, type Store } from "./db.ts";
import { readDocument, type ReaderConfig } from "./documents.ts";
import { checkSource, clientIp, cookie, Failure, limit, oneOf, readJson, send, text } from "./http.ts";
import { canMail, sendSignInCode, type MailConfig } from "./mail.ts";
import { medicinesFor, stateFor } from "./state.ts";

export interface ApiOptions {
  store: Store;
  reader: ReaderConfig;
  /** Shows sign-in codes on screen and offers the prototype controls. Never on for real use. */
  demo: boolean;
  /** The site's address. Only its pages may use the API; https makes the cookie Secure. */
  publicUrl?: string | null;
  trustProxy?: boolean;
  mail?: MailConfig;
}

const COOKIE = "sh_session";
const MINUTE = 60_000;
/** NFR-15: staff are signed out after 30 minutes idle. Families stay for a week. */
const idleLimit = (role: Role) => (FAMILY_ROLES.includes(role) ? 7 * 24 * 60 * MINUTE : 30 * MINUTE);
export const LONGEST_SESSION = 7 * 24 * 60 * MINUTE;

/** The demo day is fixed; its time of day follows the chosen morning-call situation. */
const CLOCK: Record<CheckState, string> = { received: "09:14", waiting: "08:20", missed: "09:46", unknown: "09:30" };
/** Dhaka time, "2026-12-04T09:14". Bangladesh is UTC+6 all year. */
export const dhakaNow = () => new Date(Date.now() + 6 * 60 * MINUTE).toISOString().slice(0, 16);

export function createApi({ store, reader, demo, publicUrl = null, trustProxy = false, mail = { resendKey: "", from: "" } }: ApiOptions) {
  const secure = publicUrl?.startsWith("https://") ? "; Secure" : "";
  const sessionCookie = (token: string, maxAge?: number) =>
    `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/${secure}${maxAge === undefined ? "" : `; Max-Age=${maxAge}`}`;
  /** In demo mode the time of day follows the open family's morning-call situation. */
  const nowOf = async (family: string | null) =>
    demo ? `${TODAY}T${CLOCK[family ? await store.setting<CheckState>(family, "check") : "received"]}` : dhakaNow();

  /** The family this person has open: the one they chose, if they may still open it, else their first. */
  async function openFamily(user: User | null, chosen: string | null) {
    if (!user) return null;
    const families = await store.familiesFor(user);
    return (families.find((f) => f.id === chosen) ?? families[0])?.id ?? null;
  }

  async function sessionUser(req: IncomingMessage): Promise<(User & { family: string | null }) | null> {
    const token = cookie(req, COOKIE);
    if (!token) return null;
    const row = await store.one<User & { seen_at: number; family_id: string | null }>(
      "SELECT u.id, u.name, u.role, u.title, s.seen_at, s.family_id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND NOT u.disabled",
      sha(token),
    );
    if (!row) return null;
    if (Date.now() - row.seen_at > idleLimit(row.role)) {
      await store.run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
      return null;
    }
    // Written at most once a minute, not on every request.
    if (Date.now() - row.seen_at > MINUTE) await store.run("UPDATE sessions SET seen_at = ? WHERE token_hash = ?", Date.now(), sha(token));
    return { id: row.id, name: row.name, role: row.role, title: row.title, family: row.family_id };
  }

  async function signIn(req: IncomingMessage, res: ServerResponse, userId: string) {
    const old = cookie(req, COOKIE);
    if (old) await store.run("DELETE FROM sessions WHERE token_hash = ?", sha(old));
    const token = randomBytes(32).toString("base64url");
    await store.run("INSERT INTO sessions (token_hash, user_id, created_at, seen_at) VALUES (?,?,?,?)", sha(token), userId, Date.now(), Date.now());
    const user = (await store.one<User>("SELECT id, name, role, title FROM users WHERE id = ?", userId))!;
    const family = await openFamily(user, null);
    await store.run("UPDATE sessions SET family_id = ? WHERE token_hash = ?", family, sha(token));
    const now = await nowOf(family);
    await store.audit(now, user.name, "Signed in");
    // Families keep the cookie for a week; staff get one that ends with the browser.
    const maxAge = FAMILY_ROLES.includes(user.role) ? idleLimit(user.role) / 1000 : undefined;
    send(res, 200, { user: { ...user }, state: await stateFor(store, user, family), now }, { "Set-Cookie": sessionCookie(token, maxAge) });
  }

  /** The public page behind a card: only what a neighbour or doctor needs, and only for a current card. */
  async function emergencyPage(token: string) {
    const card = /^[\w-]{22}$/.test(token) ? await store.findCard(token) : null;
    // Revoked and made-up codes get the same answer, which reveals nothing about anyone.
    if (!card) return { valid: false, desk: await deskPhone() };
    const { family, elder } = card;
    const profile = await store.profile(family);
    const { medicines: _medicines, ...person } = profile.elders[elder];
    // FR-33: every view is recorded and the family is told.
    const at = await nowOf(family);
    const place = demo ? "Opened in a web browser (this prototype)" : "Opened in a web browser";
    await store.transaction(async () => {
      if (await store.one("SELECT 1 FROM card_views WHERE family_id = ? AND elder = ? AND at = ? AND place = ?", family, elder, at, place)) return;
      await store.run("INSERT INTO card_views (family_id, elder, at, place) VALUES (?,?,?,?)", family, elder, at, place);
      await store.audit(at, "Public", `Opened ${person.name}'s emergency page`, family);
    });
    return {
      valid: true,
      elder,
      person,
      emergency: profile.emergency,
      contacts: { family: profile.people.daughter, neighbour: profile.people.neighbour },
      desk: profile.people.desk.phone,
      medicines: (await medicinesFor(store, family, elder)).map((m) => ({ name: m.name, timing: m.timing })),
    };
  }

  /** The desk number for a page that has no family: the first family's, which is the service's. */
  async function deskPhone() {
    const first = await store.one<{ id: string }>("SELECT id FROM families ORDER BY n LIMIT 1");
    return first ? (await store.profile(first.id)).people.desk.phone : "";
  }

  async function route(req: IncomingMessage, res: ServerResponse, path: string) {
    checkSource(req, publicUrl);
    const from = clientIp(req, trustProxy);
    const session = await sessionUser(req);
    const user: User | null = session && { id: session.id, name: session.name, role: session.role, title: session.title };
    let family = await openFamily(user, session?.family ?? null);
    const need = (...roles: Role[]) => {
      if (!user) throw new Failure(401, "Please sign in.");
      if (roles.length && !roles.includes(user.role)) throw new Failure(403, "Your account is not allowed to do this.");
      return user;
    };
    const fresh = async () => send(res, 200, { user, state: await stateFor(store, user, family), now: await nowOf(family), demo });
    const needFamily = () => {
      if (!family) throw new Failure(409, "No family is open. Choose a family first.");
      return family;
    };

    if (req.method === "GET") {
      if (path === "/state") return fresh();
      if (path.startsWith("/card/")) {
        limit(`card:${from}`, 30);
        res.setHeader("X-Robots-Tag", "noindex");
        return send(res, 200, await emergencyPage(path.slice(6)));
      }
      const file = /^\/documents\/(\d+)\/file$/.exec(path);
      if (file) {
        const who = need("owner", "member", "carer", "lead");
        const open = needFamily();
        const { body, mime } = await documentFile(store, open, Number(file[1]));
        await store.audit(await nowOf(open), who.name, "Opened a health document", open);
        res.writeHead(200, { "Content-Type": mime, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
        return res.end(body);
      }
      if (path === "/export") {
        const who = need("owner");
        const open = needFamily();
        const state = await stateFor(store, who, open);
        await store.audit(await nowOf(open), who.name, "Downloaded the family's data", open);
        return send(res, 200, { sample: demo, careItems: state.items, ledger: state.ledger, questions: state.questions, medicines: state.medicines });
      }
      // The link on a card, for the prototype controls only.
      if (path === "/demo/card" && demo) {
        const open = needFamily();
        return send(res, 200, { token: store.cardToken(open, "amma", (await store.setting<Record<ElderId, number>>(open, "cardVersion")).amma) });
      }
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
      limit(`code:${contact}`, 3);
      const account = await store.one<{ id: string }>("SELECT id FROM users WHERE contact = ? AND NOT disabled", contact);
      let demoCode: string | undefined;
      if (account) {
        const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
        await store.run(
          "INSERT INTO login_codes (user_id, code_hash, expires_at, attempts) VALUES (?,?,?,0) ON CONFLICT (user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0",
          account.id,
          sha(code),
          Date.now() + 10 * MINUTE,
        );
        if (demo) demoCode = code;
        // Not awaited, so the answer takes as long whether or not there is an account.
        if (canMail(mail)) void sendSignInCode(mail, contact, code);
        // Without a mail service (local use only: production needs one), the code goes to the server log.
        else console.log(`[sign-in] code for ${contact}: ${code}`);
      }
      // The same answer either way, so nobody can find out who has an account.
      return send(res, 200, { sent: true, demoCode });
    }

    if (path === "/auth/verify") {
      limit(`verify:${from}`, 20);
      const contact = text(input.contact, 120).toLowerCase();
      const code = text(input.code, 6);
      const wrong = new Failure(401, "That code is not right, or it has expired.");
      const userId = await store.transaction(async () => {
        const row = await store.one<{ user_id: string; code_hash: string; expires_at: number; attempts: number }>(
          "SELECT c.* FROM login_codes c JOIN users u ON u.id = c.user_id WHERE u.contact = ? AND NOT u.disabled FOR UPDATE OF c",
          contact,
        );
        if (!row || row.expires_at < Date.now() || row.attempts >= 5) return null;
        const given = Buffer.from(sha(code));
        if (!timingSafeEqual(given, Buffer.from(row.code_hash))) {
          await store.run("UPDATE login_codes SET attempts = attempts + 1 WHERE user_id = ?", row.user_id);
          return null;
        }
        await store.run("DELETE FROM login_codes WHERE user_id = ?", row.user_id);
        return row.user_id;
      });
      if (!userId) throw wrong;
      return signIn(req, res, userId);
    }

    if (path === "/auth/demo") {
      if (!demo) throw new Failure(404, "Not found.");
      return signIn(
        req,
        res,
        oneOf(
          input.user,
          USERS.map((u) => u.id),
        ),
      );
    }

    if (path === "/auth/logout") {
      const token = cookie(req, COOKIE);
      if (token) await store.run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
      return send(res, 200, { user: null, state: await stateFor(store, null, null), now: await nowOf(null), demo }, { "Set-Cookie": sessionCookie("", 0) });
    }

    if (path === "/leads") {
      limit(`lead:${from}`, 5);
      const email = text(input.email, 120, "Enter an email address like name@example.com.");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Failure(400, "Enter an email address like name@example.com.");
      const lead = {
        at: await nowOf(null),
        name: text(input.name, 80, "Enter your name."),
        email,
        city: text(input.city, 40),
        who: text(input.who, 40),
        area: text(input.area, 80, "Enter the area your parents live in."),
        plan: text(input.plan, 20),
        notes: text(input.notes, 1000),
      };
      await store.run("INSERT INTO leads (data) VALUES (?)", JSON.stringify(lead));
      return send(res, 200, { sent: true });
    }

    if (path === "/demo/check" || path === "/demo/reset") {
      if (!demo) throw new Failure(404, "Not found.");
      if (path === "/demo/check") {
        const open = needFamily();
        await store.transaction(() => setDemoCheck(store, open, input.check));
      } else {
        await store.reset();
        family = await openFamily(user, family);
      }
      return fresh();
    }

    if (path === "/family/select") {
      const who = need();
      const id = text(input.id, 60, "Choose a family.");
      if (!(await store.canOpen(who, id))) throw new Failure(403, "Your account can't open that family.");
      await store.run("UPDATE sessions SET family_id = ? WHERE token_hash = ?", id, sha(cookie(req, COOKIE)!));
      family = id;
      return fresh();
    }

    // Office changes are to the service as a whole, not to the family open.
    if (path.startsWith("/actions/") && Object.hasOwn(OFFICE_ACTIONS, path.slice(9))) {
      const action = OFFICE_ACTIONS[path.slice(9)];
      const who = need(...action.roles);
      const now = await nowOf(family);
      await store.transaction(() => action.run({ store, user: who, now }, input));
      family = await openFamily(user, family);
      return fresh();
    }

    const name = path.startsWith("/actions/") ? path.slice(9) : "";
    if (!Object.hasOwn(ACTIONS, name)) throw new Failure(404, "Not found.");
    const action = ACTIONS[name];
    const who = need(...action.roles);
    const open = needFamily();
    const now = await nowOf(open);
    const profile = await store.profile(open);
    await store.transaction(() => action.run({ store, family: open, profile, user: who, now }, input));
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
