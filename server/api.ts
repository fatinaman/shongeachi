/*
  The HTTP API. Used three ways: by `npm start`, and inside Vite's dev and preview servers.

  GET  /api/state                     what this person may see of the family they have open
  POST /api/family/select             open another family this person may open
  POST /api/actions/<name>            make a change (see actions.ts); ?family=<id> for another of your families
  POST /api/auth/password            sign in with email or username and password; owners and
                                      staff then get a 6-digit code by email (FR-09)
  POST /api/auth/verify               the code from the email (6 digits; with Supabase Auth, as many as it sends)
  POST /api/auth/supabase             a link that came back through Supabase's own page, with its access token
  POST /api/auth/link, link/verify    passwordless: a one-time sign-in link by email
  POST /api/account/password, update  your own password, name and username
  POST /api/location, location/stop   a companion on duty shares where they are, or stops
  POST /api/auth/logout               sign out
  GET  /api/parent                    the parents' screen, for a phone signed in with the family's code
  POST /api/parent/signin, /signout   a parent's phone signs in with the 6-digit code, or out
  GET  /api/card/<token>              public emergency page, logged
  POST /api/leads                     public joining request
  GET  /api/apply/times, POST /apply  public: free interview times, and applying to be a companion
  POST /api/book                      public: book care, making the family's account (then signed in)
  GET  /api/documents/<id>/file       an uploaded file
  GET  /api/media/<id>                a voice note or receipt photo (?download for a file)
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
import { mediaFile } from "./media.ts";
import { shareLocation, stopSharing } from "./locations.ts";
import { checkSource, clientIp, cookie, Failure, limit, oneOf, readJson, send, text } from "./http.ts";
import { canMail, sendMail, sendSignInCode, sendSignInLink, type MailConfig } from "./mail.ts";
import { addApplication, freeUsername, openTimes, readApplication, RECRUITMENT_ACTIONS } from "./recruitment.ts";
import { REQUEST_ACTIONS } from "./requests.ts";
import { REPORT_ACTIONS } from "./reports.ts";
import { markOverdue } from "./overdue.ts";
import { addBooking, BOOKING_ACTIONS, readBooking } from "./booking.ts";
import { checkPassword, hashPassword, weakPassword } from "./passwords.ts";
import { medicinesFor, stateFor } from "./state.ts";
import { supabaseAuth, type AuthService, type SupabaseConfig } from "./supabaseAuth.ts";
import { checkWrongCodes, noteWrongCode, PARENT_COOKIE, PARENT_IDLE, parentFamily, parentScreen, parentSignIn, parentSignOut, readCode } from "./parents.ts";

export interface ApiOptions {
  store: Store;
  reader: ReaderConfig;
  /** Shows sign-in codes on screen and offers the prototype controls. Never on for real use. */
  demo: boolean;
  /** The site's address. Only its pages may use the API; https makes the cookie Secure. */
  publicUrl?: string | null;
  trustProxy?: boolean;
  mail?: MailConfig;
  /** Sign-in through Supabase Auth. Without it, passwords, codes and links are kept here. */
  supabase?: SupabaseConfig | null;
  /** Instead of `supabase`: a stand-in, for the tests. */
  auth?: AuthService | null;
}

/** In users.password_hash: the password is kept by Supabase Auth. */
const IN_SUPABASE = "supabase";

const COOKIE = "sh_session";
/** Changes to the service as a whole, made from the office. */
const OFFICE = { ...OFFICE_ACTIONS, ...RECRUITMENT_ACTIONS, ...BOOKING_ACTIONS, ...REQUEST_ACTIONS, ...REPORT_ACTIONS };
const MINUTE = 60_000;
/** NFR-15: staff are signed out after 30 minutes idle. Families stay for a week. */
const idleLimit = (role: Role) => (FAMILY_ROLES.includes(role) ? 7 * 24 * 60 * MINUTE : 30 * MINUTE);
export const LONGEST_SESSION = 7 * 24 * 60 * MINUTE;
/** FR-09: these roles confirm a password sign-in with a code sent to their email. */
const SECOND_STEP: Role[] = ["owner", "carer", "desk", "lead", "admin"];

/** The demo day is fixed; its time of day follows the chosen morning-call situation. */
const CLOCK: Record<CheckState, string> = { received: "09:14", waiting: "08:20", missed: "09:46", unknown: "09:30" };
/** Dhaka time, "2026-12-04T09:14". Bangladesh is UTC+6 all year. */
export const dhakaNow = () => new Date(Date.now() + 6 * 60 * MINUTE).toISOString().slice(0, 16);

export function createApi({ store, reader, demo, publicUrl = null, trustProxy = false, mail = { brevoKey: "", from: "" }, supabase, auth: given }: ApiOptions) {
  const auth = given ?? (supabase?.url && supabase.anonKey && supabase.serviceKey ? supabaseAuth(supabase) : null);
  const secure = publicUrl?.startsWith("https://") ? "; Secure" : "";
  const parentCookie = (token: string, maxAge: number) => `${PARENT_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/${secure}; Max-Age=${maxAge}`;
  /** The parents' screen for this phone, or signedIn: false. */
  const parentAnswer = async (family: string | null) =>
    family ? { signedIn: true, screen: await parentScreen(store, family, await nowOf(family)) } : { signedIn: false, desk: await deskPhone() };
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

  /** An active account, by email or username. */
  const accountOf = (contact: string) =>
    store.one<{ id: string; contact: string; role: Role; password_hash: string | null }>(
      "SELECT id, contact, role, password_hash FROM users WHERE (contact = ? OR lower(username) = ?) AND NOT disabled",
      contact,
      contact,
    );

  /** A new 6-digit code for this account, replacing any earlier one. It lasts 10 minutes. */
  async function makeCode(userId: string) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await store.run(
      "INSERT INTO login_codes (user_id, code_hash, expires_at, attempts) VALUES (?,?,?,0) ON CONFLICT (user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0",
      userId,
      sha(code),
      Date.now() + 10 * MINUTE,
    );
    return code;
  }

  /** The account's Supabase user, linked the first time it is needed. */
  async function authIdOf(account: { id: string; contact: string }) {
    const row = await store.one<{ auth_id: string | null }>("SELECT auth_id FROM users WHERE id = ?", account.id);
    if (row?.auth_id) return row.auth_id;
    const id = await auth!.userFor(account.contact);
    await store.run("UPDATE users SET auth_id = ? WHERE id = ?", id, account.id);
    return id;
  }

  /** Sample and test accounts in demo mode: their codes and links are shown on screen, never emailed. */
  const sampleAccount = (id: string) => demo && USERS.some((u) => u.id === id);

  /** Whether the password is right. With Supabase, a password set before the move is checked here once, then kept there. */
  async function passwordRight(account: { id: string; contact: string; password_hash: string | null } | null | undefined, password: string) {
    if (!auth || !account) return checkPassword(password, account?.password_hash);
    await authIdOf(account);
    if (await auth.passwordOk(account.contact, password)) return true;
    if (!(await checkPassword(password, account.password_hash))) return false;
    await auth.setPassword(await authIdOf(account), password);
    await store.run("UPDATE users SET password_hash = ? WHERE id = ?", IN_SUPABASE, account.id);
    return true;
  }

  /** Supabase emails the code and link. Its own email service sends only a few an hour, so a refusal is said plainly. */
  async function emailSignIn(contact: string) {
    try {
      await auth!.send(contact);
    } catch (error) {
      console.error("[sign-in]", (error as Error).message);
      throw new Failure(503, "We couldn't send the email just now. Wait a few minutes and try again.");
    }
  }

  /** The address the person is using, for links in emails. checkSource has already checked the host. */
  const siteOf = (req: IncomingMessage) => publicUrl ?? `http://${req.headers.host ?? "localhost"}`;

  async function sessionUser(req: IncomingMessage): Promise<(User & { family: string | null; resetUntil: number | null }) | null> {
    const token = cookie(req, COOKIE);
    if (!token) return null;
    const row = await store.one<User & { seen_at: number; family_id: string | null; reset_until: number | null }>(
      "SELECT u.id, u.name, u.role, u.title, s.seen_at, s.family_id, s.reset_until FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND NOT u.disabled",
      sha(token),
    );
    if (!row) return null;
    if (Date.now() - row.seen_at > idleLimit(row.role)) {
      await store.run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
      return null;
    }
    // Written at most once a minute, not on every request.
    if (Date.now() - row.seen_at > MINUTE) await store.run("UPDATE sessions SET seen_at = ? WHERE token_hash = ?", Date.now(), sha(token));
    return { id: row.id, name: row.name, role: row.role, title: row.title, family: row.family_id, resetUntil: row.reset_until };
  }

  /** `byLink`: for 15 minutes this session may set a new password without the old one. */
  async function signIn(req: IncomingMessage, res: ServerResponse, userId: string, byLink = false) {
    const old = cookie(req, COOKIE);
    if (old) await store.run("DELETE FROM sessions WHERE token_hash = ?", sha(old));
    const token = randomBytes(32).toString("base64url");
    await store.run(
      "INSERT INTO sessions (token_hash, user_id, created_at, seen_at, reset_until) VALUES (?,?,?,?,?)",
      sha(token),
      userId,
      Date.now(),
      Date.now(),
      byLink ? Date.now() + 15 * MINUTE : null,
    );
    const user = (await store.one<User>("SELECT id, name, role, title FROM users WHERE id = ?", userId))!;
    const family = await openFamily(user, null);
    await store.run("UPDATE sessions SET family_id = ? WHERE token_hash = ?", family, sha(token));
    const now = await nowOf(family);
    await store.audit(now, user.name, byLink ? "Signed in with an email link" : "Signed in");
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

  /** FR-14: late care items are marked overdue, checked at most every 10 minutes. */
  let overdueChecked = 0;
  async function checkOverdue() {
    if (Date.now() - overdueChecked < 10 * MINUTE) return;
    overdueChecked = Date.now();
    await markOverdue(store, await nowOf(null), (to, subject, body) => void sendMail(mail, to, subject, body)).catch((error: Error) =>
      console.error("[overdue]", error.message),
    );
  }

  async function route(req: IncomingMessage, res: ServerResponse, path: string, query = new URLSearchParams()) {
    checkSource(req, publicUrl);
    await checkOverdue();
    const from = clientIp(req, trustProxy);
    const session = await sessionUser(req);
    let user: User | null = session && { id: session.id, name: session.name, role: session.role, title: session.title };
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
      if (path === "/apply/times") {
        limit(`times:${from}`, 30);
        return send(res, 200, { times: await openTimes(store, await nowOf(null)) });
      }
      if (path === "/parent") return send(res, 200, await parentAnswer(await parentFamily(store, cookie(req, PARENT_COOKIE))));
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
      const media = /^\/media\/(m-[a-f0-9-]{1,20})$/.exec(path);
      if (media) {
        const who = need();
        const file = await mediaFile(store, who, media[1], await nowOf(family));
        const download = new URL(req.url ?? "/", "http://localhost").searchParams.has("download");
        res.writeHead(200, {
          "Content-Type": file.mime,
          "Content-Length": file.body.length,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${file.name}"`,
        });
        return res.end(file.body);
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

    // Documents, receipt photos and voice notes come as base64 inside the JSON.
    const big = ["/actions/document.add", "/actions/expense.add", "/actions/visit.save"].includes(path);
    const input = await readJson(req, big ? 9 * 1024 * 1024 : 1024 * 1024);

    if (path === "/auth/password") {
      limit(`password:${from}`, 20);
      const contact = text(input.contact, 120, "Enter your email or username.").toLowerCase();
      // Not trimmed: spaces can be part of a password.
      const password = typeof input.password === "string" ? input.password.slice(0, 200) : "";
      if (!password) throw new Failure(400, "Enter your password.");
      limit(`password:${contact}`, 5);
      const account = await accountOf(contact);
      // Checked even when there is no account, so the answer takes as long either way.
      const right = await passwordRight(account, password);
      if (!account || !right) throw new Failure(401, "That email, username or password is not right.");
      if (!SECOND_STEP.includes(account.role)) return signIn(req, res, account.id);
      // FR-09: owners and staff also type a code sent to their email.
      if (auth) {
        // Supabase makes and checks the code; this row only says the password step was passed, for 10 minutes.
        await store.run(
          "INSERT INTO login_codes (user_id, code_hash, expires_at, attempts) VALUES (?,?,?,0) ON CONFLICT (user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0",
          account.id,
          IN_SUPABASE,
          Date.now() + 10 * MINUTE,
        );
        if (sampleAccount(account.id)) return send(res, 200, { second: true, demoCode: (await auth.make(account.contact)).code });
        await emailSignIn(account.contact);
        return send(res, 200, { second: true });
      }
      const code = await makeCode(account.id);
      if (canMail(mail)) void sendSignInCode(mail, account.contact, code);
      else console.log(`[sign-in] code for ${account.contact}: ${code}`);
      return send(res, 200, { second: true, demoCode: demo ? code : undefined });
    }

    if (path === "/auth/verify") {
      limit(`verify:${from}`, 20);
      const contact = text(input.contact, 120).toLowerCase();
      const code = text(input.code, 10);
      const wrong = new Failure(401, "That code is not right, or it has expired.");
      if (auth) {
        const row = await store.one<{ user_id: string; contact: string; code_hash: string; expires_at: number; attempts: number }>(
          "SELECT c.user_id, u.contact, c.code_hash, c.expires_at, c.attempts FROM login_codes c JOIN users u ON u.id = c.user_id WHERE (u.contact = ? OR lower(u.username) = ?) AND NOT u.disabled",
          contact,
          contact,
        );
        if (!row || row.code_hash !== IN_SUPABASE || row.expires_at < Date.now() || row.attempts >= 5) throw wrong;
        if ((await auth.checkCode(row.contact, code)) !== row.contact.toLowerCase()) {
          await store.run("UPDATE login_codes SET attempts = attempts + 1 WHERE user_id = ?", row.user_id);
          throw wrong;
        }
        await store.run("DELETE FROM login_codes WHERE user_id = ?", row.user_id);
        return signIn(req, res, row.user_id);
      }
      const userId = await store.transaction(async () => {
        const row = await store.one<{ user_id: string; code_hash: string; expires_at: number; attempts: number }>(
          "SELECT c.* FROM login_codes c JOIN users u ON u.id = c.user_id WHERE (u.contact = ? OR lower(u.username) = ?) AND NOT u.disabled FOR UPDATE OF c",
          contact,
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

    if (path === "/auth/link") {
      limit(`link:${from}`, 10);
      const contact = text(input.contact, 120, "Enter your email or username.").toLowerCase();
      limit(`link:${contact}`, 3);
      const account = await accountOf(contact);
      let demoLink: string | undefined;
      if (account && auth) {
        await authIdOf(account);
        if (sampleAccount(account.id)) demoLink = `${siteOf(req)}/#/signin/link/${(await auth.make(account.contact)).tokenHash}`;
        else await emailSignIn(account.contact);
      } else if (account) {
        const token = randomBytes(32).toString("base64url");
        await store.run("INSERT INTO login_links (token_hash, user_id, expires_at) VALUES (?,?,?)", sha(token), account.id, Date.now() + 15 * MINUTE);
        const link = `${siteOf(req)}/#/signin/link/${token}`;
        if (demo) demoLink = link;
        // Not awaited, so the answer takes as long whether or not there is an account.
        void sendSignInLink(mail, account.contact, link);
      }
      // The same answer either way, so nobody can find out who has an account.
      return send(res, 200, { sent: true, demoLink });
    }

    if (path === "/auth/link/verify") {
      limit(`link-verify:${from}`, 20);
      const token = text(input.token, 64);
      if (auth) {
        const email = await auth.checkLink(token);
        const account = email ? await accountOf(email) : null;
        if (!account) throw new Failure(401, "That sign-in link has been used or has expired. Ask for a new one.");
        return signIn(req, res, account.id, true);
      }
      const userId = await store.transaction(async () => {
        const row = await store.one<{ user_id: string; expires_at: number }>(
          "SELECT l.user_id, l.expires_at FROM login_links l JOIN users u ON u.id = l.user_id WHERE l.token_hash = ? AND NOT u.disabled FOR UPDATE OF l",
          sha(token),
        );
        // A link works once.
        if (row) await store.run("DELETE FROM login_links WHERE token_hash = ?", sha(token));
        return row && row.expires_at >= Date.now() ? row.user_id : null;
      });
      if (!userId) throw new Failure(401, "That sign-in link has been used or has expired. Ask for a new one.");
      return signIn(req, res, userId, true);
    }

    // A link that went through Supabase's own page comes back with an access token.
    if (path === "/auth/supabase") {
      limit(`link-verify:${from}`, 20);
      if (!auth) throw new Failure(404, "Not found.");
      const email = await auth.checkAccessToken(text(input.accessToken, 4000, "No sign-in token."));
      const account = email ? await accountOf(email) : null;
      if (!account) throw new Failure(401, "That sign-in link has been used or has expired. Ask for a new one.");
      return signIn(req, res, account.id, true);
    }

    if (path === "/account/password") {
      const who = need();
      limit(`account:${who.id}`, 10);
      const account = (await store.one<{ contact: string; password_hash: string | null }>("SELECT contact, password_hash FROM users WHERE id = ?", who.id))!;
      const next = typeof input.next === "string" ? input.next : "";
      const weak = weakPassword(next, account.contact);
      if (weak) throw new Failure(400, weak);
      // Signed in by a link in the last 15 minutes ("forgot my password"), or no password yet: the old one is not asked for.
      const resetting = (session?.resetUntil ?? 0) > Date.now() || !account.password_hash;
      if (!resetting && !(await passwordRight({ id: who.id, ...account }, typeof input.current === "string" ? input.current : "")))
        throw new Failure(401, "Your current password is not right.");
      if (auth) await auth.setPassword(await authIdOf({ id: who.id, contact: account.contact }), next);
      const hash = auth ? IN_SUPABASE : await hashPassword(next);
      await store.transaction(async () => {
        await store.run("UPDATE users SET password_hash = ? WHERE id = ?", hash, who.id);
        // Every other session of this account is signed out.
        await store.run("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", who.id, sha(cookie(req, COOKIE)!));
        await store.run("UPDATE sessions SET reset_until = NULL WHERE token_hash = ?", sha(cookie(req, COOKIE)!));
        await store.audit(await nowOf(family), who.name, "Changed their password");
      });
      return fresh();
    }

    // A companion on duty shares where they are; turning it off deletes it.
    if (path === "/location") {
      const who = need("carer");
      limit(`location:${who.id}`, 10);
      await shareLocation(store, who.id, input, await nowOf(family));
      return fresh();
    }
    if (path === "/location/stop") {
      const who = need("carer");
      await stopSharing(store, who.id);
      await store.audit(await nowOf(family), who.name, "Stopped sharing their location");
      return fresh();
    }
    if (path === "/account/update") {
      const who = need();
      const name = text(input.name, 80, "Enter your full name.");
      if (name.length < 2) throw new Failure(400, "Enter your full name.");
      const username = text(input.username, 30, "Choose a username.").toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) throw new Failure(400, "A username has 3 to 30 letters, numbers, dots, dashes or underscores.");
      await store.transaction(async () => {
        if (await store.one("SELECT 1 FROM users WHERE lower(username) = ? AND id <> ?", username, who.id))
          throw new Failure(409, "That username is taken. Choose another.");
        if (await store.one("SELECT 1 FROM users WHERE contact = ? AND id <> ?", username, who.id))
          throw new Failure(409, "That username is taken. Choose another.");
        await store.run("UPDATE users SET name = ?, username = ? WHERE id = ?", name, username, who.id);
        await store.audit(await nowOf(family), name, who.name === name ? "Changed their username" : `Changed their name from ${who.name}`);
      });
      user = { ...who, name };
      return fresh();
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

    if (path === "/parent/signin") {
      // Few tries: a code is short, so guessing must be slow.
      limit(`parent:${from}`, 5);
      checkWrongCodes(from);
      const signed = await parentSignIn(store, readCode(input.code));
      if (!signed) {
        noteWrongCode(from);
        throw new Failure(400, "That code didn't match. Check it with your family.");
      }
      await store.audit(await nowOf(signed.family), "Parents' phone", "Signed in to the parents' screen with the family code", signed.family);
      return send(res, 200, await parentAnswer(signed.family), { "Set-Cookie": parentCookie(signed.token, PARENT_IDLE / 1000) });
    }
    if (path === "/parent/signout") {
      await parentSignOut(store, cookie(req, PARENT_COOKIE));
      return send(res, 200, await parentAnswer(null), { "Set-Cookie": parentCookie("", 0) });
    }

    if (path === "/auth/logout") {
      const token = cookie(req, COOKIE);
      if (token) await store.run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
      return send(res, 200, { user: null, state: await stateFor(store, null, null), now: await nowOf(null), demo }, { "Set-Cookie": sessionCookie("", 0) });
    }

    if (path === "/apply") {
      limit(`apply:${from}`, 10);
      const now = await nowOf(null);
      const data = readApplication(input, now);
      const interview = text(input.interview, 16, "Choose a time for your interview.");
      const ref = await store.transaction(() => addApplication(store, now, data, interview));
      void sendMail(
        mail,
        data.email,
        `Your Shongeachi application ${ref}`,
        `Thank you for applying to be a Shongeachi companion, ${data.name}.

Your interview: ${interview.replace("T", " at ")} (Dhaka time), at our office. Bring your national ID card and any certificates.

Your reference: ${ref}. To change the time, reply to this email or call the desk.`,
      );
      return send(res, 200, { ref, interview });
    }

    if (path === "/book") {
      limit(`book:${from}`, 10);
      const now = await nowOf(null);
      const data = readBooking(input, now);
      const password = typeof input.password === "string" ? input.password : "";
      const weak = weakPassword(password, data.owner.email);
      if (weak) throw new Failure(400, weak);
      const hash = auth ? IN_SUPABASE : await hashPassword(password);
      const { userId, ref } = await store.transaction(async () => {
        if (await store.one("SELECT 1 FROM users WHERE contact = ?", data.owner.email))
          throw new Failure(409, "This email already has an account. Sign in first, or use another email.");
        const id = `u-${crypto.randomUUID().slice(0, 8)}`;
        await store.run(
          "INSERT INTO users (id, name, contact, role, title, username, password_hash) VALUES (?,?,?,'owner',?,?,?)",
          id,
          data.owner.name,
          data.owner.email,
          `${data.owner.relation}, family owner`,
          await freeUsername(store, data.owner.name),
          hash,
        );
        return { userId: id, ref: await addBooking(store, now, id, data) };
      });
      if (auth)
        try {
          await auth.setPassword(await authIdOf({ id: userId, contact: data.owner.email }), password);
        } catch (error) {
          // The booking stands. Without a password they sign in with "Email me a link" and choose one.
          console.error("[book]", (error as Error).message);
          await store.run("UPDATE users SET password_hash = NULL WHERE id = ?", userId);
        }
      void sendMail(
        mail,
        data.owner.email,
        `Your Shongeachi booking ${ref}`,
        `Thank you, ${data.owner.name}. We have your booking ${ref} for ${data.amma.name} and ${data.abba.name}.

The office will choose a care manager and confirm the first visit within a working day. You can follow it when you sign in: ${siteOf(req)}/#/signin`,
      );
      // The new account is signed in, to follow the booking.
      return signIn(req, res, userId);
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
    if (path.startsWith("/actions/") && Object.hasOwn(OFFICE, path.slice(9))) {
      const action = OFFICE[path.slice(9)];
      const who = need(...action.roles);
      const now = await nowOf(family);
      const outbox: [string, string, string][] = [];
      const notify = (to: string, subject: string, body: string) => void outbox.push([to, subject, body]);
      await store.transaction(() => action.run({ store, user: who, now, notify, site: siteOf(req) }, input));
      // Emails go only once the change is saved.
      for (const [to, subject, body] of outbox) void sendMail(mail, to, subject, body);
      family = await openFamily(user, family);
      return fresh();
    }

    const name = path.startsWith("/actions/") ? path.slice(9) : "";
    if (!Object.hasOwn(ACTIONS, name)) throw new Failure(404, "Not found.");
    const action = ACTIONS[name];
    const who = need(...action.roles);
    // ?family= acts for another family this person may open (a companion's other families),
    // without changing the one open on screen.
    const other = query.get("family");
    if (other && !(await store.canOpen(who, other))) throw new Failure(403, "Your account can't open that family.");
    const open = other || needFamily();
    const now = await nowOf(open);
    const profile = await store.profile(open);
    await store.transaction(() => action.run({ store, family: open, profile, user: who, now }, input));
    return fresh();
  }

  /** Connect-style middleware: anything outside /api is passed on. */
  return function api(req: IncomingMessage, res: ServerResponse, next: () => void) {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/")) return next();
    route(req, res, url.pathname.slice(4), url.searchParams).catch((error: unknown) => {
      if (res.headersSent) return res.end();
      if (error instanceof Failure) return send(res, error.status, { error: error.message });
      // Never log request bodies: they can hold health details (NFR-16).
      console.error("[api]", (error as Error).message);
      send(res, 500, { error: "Something went wrong on the server." });
    });
  };
}
