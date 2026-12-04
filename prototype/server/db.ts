/*
  The database: SQLite through Node's built-in module, one file at server/data/shongeachi.db.
  Money is stored as integer paisa. History and the audit log can only be added to (SRS 7.3).
*/
import { createHash, createHmac, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Role } from "../src/data/rules.ts";
import { ELDERS, ITEMS, LEDGER } from "../src/data/seed.ts";
import type { CareItem, Draft, ElderId, LedgerLine } from "../src/data/types.ts";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL, title TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS login_codes (
  user_id TEXT PRIMARY KEY REFERENCES users(id), code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS care_items (
  id TEXT PRIMARY KEY, elder TEXT NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL, due TEXT NOT NULL,
  vendor_paisa INTEGER NOT NULL, fee_paisa INTEGER NOT NULL, data TEXT NOT NULL, position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS history (
  n INTEGER PRIMARY KEY, item_id TEXT NOT NULL, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ledger (
  id TEXT PRIMARY KEY, date TEXT NOT NULL, what TEXT NOT NULL, elder TEXT NOT NULL,
  vendor_paisa INTEGER NOT NULL, fee_paisa INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'BDT',
  approved_by TEXT NOT NULL, receipt TEXT, no_receipt TEXT, position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS medicines (
  n INTEGER PRIMARY KEY, elder TEXT NOT NULL, name TEXT NOT NULL, dose TEXT NOT NULL, timing TEXT NOT NULL,
  source TEXT NOT NULL, confirmed_by TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, elder TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY, elder TEXT NOT NULL, name TEXT NOT NULL, date TEXT NOT NULL, file TEXT, mime TEXT
);
CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY, elder TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pauses (id INTEGER PRIMARY KEY, from_date TEXT NOT NULL, to_date TEXT NOT NULL, reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS complaints (id TEXT PRIMARY KEY, text TEXT NOT NULL, raised TEXT NOT NULL, status TEXT NOT NULL, position INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites (n INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visit_records (id TEXT PRIMARY KEY, saved_at TEXT NOT NULL, minutes INTEGER NOT NULL, serious INTEGER NOT NULL, answers TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS received (client_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS card_views (n INTEGER PRIMARY KEY, elder TEXT NOT NULL, at TEXT NOT NULL, place TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS desk_steps (n INTEGER PRIMARY KEY, case_id TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS desk_closed (case_id TEXT PRIMARY KEY, outcome TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS leads (n INTEGER PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit (n INTEGER PRIMARY KEY, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS history_no_update BEFORE UPDATE ON history BEGIN SELECT RAISE(ABORT, 'history is append-only'); END;
`;

export const USERS: { id: string; name: string; contact: string; role: Role; title: string }[] = [
  { id: "nadia", name: "Nadia Rahman", contact: "nadia@example.com", role: "owner", title: "Daughter in Toronto, owner" },
  { id: "tanvir", name: "Tanvir Rahman", contact: "tanvir@example.com", role: "member", title: "Son in Dubai, member" },
  { id: "shirin", name: "Shirin Karim", contact: "shirin@example.com", role: "viewer", title: "Aunt, viewer" },
  { id: "rumana", name: "Rumana Akter", contact: "rumana@example.com", role: "carer", title: "Care manager" },
  { id: "imran", name: "Imran", contact: "imran@example.com", role: "desk", title: "Desk operator" },
  { id: "nasrin", name: "Nasrin Sultana", contact: "nasrin@example.com", role: "lead", title: "Care lead (nurse)" },
  { id: "admin", name: "Administrator", contact: "admin@example.com", role: "admin", title: "Administrator" },
  // Test accounts for whoever is checking the prototype (see README, "Testing the prototype").
  { id: "testuser", name: "Test User", contact: "user@test.com", role: "owner", title: "Test account: family user (owner)" },
  { id: "testcompanion", name: "Test Companion", contact: "companion@test.com", role: "carer", title: "Test account: companion (care manager)" },
];

export const paisa = (taka: number) => Math.round(taka * 100);
export const sha = (value: string) => createHash("sha256").update(value).digest("hex");

export class Store {
  db: DatabaseSync;
  filesDir: string;
  private secret: Buffer;

  /** `dir` holds the database, uploaded files and the secret. Pass ":memory:" for tests. */
  constructor(dir: string) {
    const memory = dir === ":memory:";
    this.filesDir = memory ? "" : join(dir, "files");
    if (!memory) mkdirSync(this.filesDir, { recursive: true });
    this.db = new DatabaseSync(memory ? ":memory:" : join(dir, "shongeachi.db"));
    this.db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
    this.db.exec(SCHEMA);
    this.secret = memory ? randomBytes(32) : this.loadSecret(join(dir, "secret.key"));
    const fresh = !this.one("SELECT 1 FROM users");
    this.seedUsers();
    if (fresh) this.transaction(() => this.seedData());
  }

  private loadSecret(path: string) {
    try {
      return readFileSync(path);
    } catch {
      const secret = randomBytes(32);
      writeFileSync(path, secret, { mode: 0o600 });
      return secret;
    }
  }

  run(sql: string, ...values: SQLInputValue[]) {
    return this.db.prepare(sql).run(...values);
  }
  one<T = Record<string, unknown>>(sql: string, ...values: SQLInputValue[]) {
    return this.db.prepare(sql).get(...values) as T | undefined;
  }
  all<T = Record<string, unknown>>(sql: string, ...values: SQLInputValue[]) {
    return this.db.prepare(sql).all(...values) as T[];
  }

  transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  setting<T>(key: string): T {
    return JSON.parse(this.one<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)!.value) as T;
  }
  set(key: string, value: unknown) {
    this.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
  }

  /*
    NFR-14: the code on a card is 128 bits that cannot be guessed. It is derived from a secret
    that stays on the server, so the code itself is never written to the database.
  */
  cardToken(elder: ElderId, version: number) {
    return createHmac("sha256", this.secret).update(`card:${elder}:${version}`).digest("base64url").slice(0, 22);
  }

  saveItem(item: CareItem, position?: number) {
    const { id, elder, kind, state, due, vendorCost, fee, history: _history, ...rest } = item;
    const at = position ?? (this.one<{ p: number }>("SELECT position AS p FROM care_items WHERE id = ?", id)?.p ?? this.first("care_items"));
    this.run(
      `INSERT INTO care_items (id, elder, kind, state, due, vendor_paisa, fee_paisa, data, position) VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET state = excluded.state, due = excluded.due, vendor_paisa = excluded.vendor_paisa, fee_paisa = excluded.fee_paisa, data = excluded.data`,
      id, elder, kind, state, due, paisa(vendorCost), paisa(fee), JSON.stringify(rest), at,
    );
  }

  /** A position before everything already in the table, so new rows are listed first. */
  first(table: "care_items" | "ledger" | "complaints") {
    return this.one<{ p: number }>(`SELECT COALESCE(MIN(position), 0) - 1 AS p FROM ${table}`)!.p;
  }

  addHistory(itemId: string, at: string, who: string, what: string) {
    this.run("INSERT INTO history (item_id, at, who, what) VALUES (?,?,?,?)", itemId, at, who, what);
  }

  addLedger(line: LedgerLine, position = this.first("ledger")) {
    this.run(
      "INSERT INTO ledger (id, date, what, elder, vendor_paisa, fee_paisa, approved_by, receipt, no_receipt, position) VALUES (?,?,?,?,?,?,?,?,?,?)",
      line.id, line.date, line.what, line.elder, paisa(line.vendorCost), paisa(line.fee), line.approvedBy,
      line.receipt ? JSON.stringify(line.receipt) : null, line.noReceipt ?? null, position,
    );
  }

  audit(at: string, who: string, what: string) {
    this.run("INSERT INTO audit (at, who, what) VALUES (?,?,?)", at, who, what);
  }

  /** Puts the demo data back. Accounts and the secret stay, so nobody is signed out. */
  reset() {
    this.transaction(() => {
      this.db.exec("DROP TRIGGER audit_no_delete");
      for (const table of ["settings", "care_items", "history", "ledger", "medicines", "drafts", "documents", "questions", "pauses", "complaints", "invites", "visit_records", "received", "card_views", "desk_steps", "desk_closed", "leads", "audit"])
        this.db.exec(`DELETE FROM ${table}`);
      this.db.exec(SCHEMA); // puts the trigger back
      this.seedData();
    });
    if (this.filesDir) {
      rmSync(this.filesDir, { recursive: true, force: true });
      mkdirSync(this.filesDir, { recursive: true });
    }
  }

  /** Adds any sample or test account that is missing. Safe to run on every start: existing rows are left alone. */
  seedUsers() {
    this.transaction(() => {
      for (const u of USERS) this.run("INSERT OR IGNORE INTO users (id, name, contact, role, title) VALUES (?,?,?,?,?)", u.id, u.name, u.contact, u.role, u.title);
    });
  }

  private seedData() {
    const settings = {
      check: "received",
      limits: { amma: 2000, abba: 2000 },
      cardVersion: { amma: 1, abba: 1 },
      deadline: "09:00",
      grace: 30,
      activeDays: [true, true, true, true, true, true, true],
      plan: "pashe",
      nextPlan: null,
      cycle: "monthly",
      pausedFrom: null,
      cancelled: false,
      channels: { whatsapp: true, sms: true, email: false },
    };
    for (const [key, value] of Object.entries(settings)) this.set(key, value);

    ITEMS.forEach((item, i) => {
      this.saveItem(item, i);
      for (const h of item.history) this.addHistory(item.id, h.at, h.who, h.what);
    });
    LEDGER.forEach((line, i) => this.addLedger(line, i));
    for (const elder of Object.values(ELDERS))
      for (const m of elder.medicines)
        this.run("INSERT INTO medicines (elder, name, dose, timing, source, confirmed_by) VALUES (?,?,?,?,?,?)", elder.id, m.name, m.dose, m.timing, m.source, m.confirmedBy);

    const draft: Draft = {
      id: "d-losartan",
      elder: "amma",
      date: "2026-11-28",
      doctor: "Dr. Haider (sample)",
      patientName: "Rokeya Rahman",
      medicines: [{ name: "Losartan 50 mg", dose: "1 tablet", timing: "Morning", duration: "Continue", written: "Tab. Losartan 50, 1 + 0 + 0, continue", unclear: false }],
      instructions: [],
      warnings: [],
      image: "",
    };
    this.run("INSERT INTO drafts (id, elder, data) VALUES (?,?,?)", draft.id, draft.elder, JSON.stringify(draft));

    for (const [elder, name, date] of [
      ["amma", "Prescription, Dr. Haider (sample)", "2026-11-28"],
      ["amma", "HbA1c report", "2026-07-14"],
      ["abba", "ECG report", "2026-10-14"],
      ["abba", "Prescription, cardiologist", "2026-10-14"],
    ])
      this.run("INSERT INTO documents (elder, name, date) VALUES (?,?,?)", elder, name, date);

    for (const [elder, text] of [
      ["amma", "Is the knee pain a reason to change anything?"],
      ["amma", "Can the night Metformin be taken with dinner?"],
      ["abba", "Should he see a hearing specialist again?"],
    ])
      this.run("INSERT INTO questions (elder, text) VALUES (?,?)", elder, text);

    this.run("INSERT INTO pauses (from_date, to_date, reason) VALUES (?,?,?)", "2026-11-20", "2026-11-22", "Visiting her sister");
    this.run("INSERT INTO complaints (id, text, raised, status, position) VALUES (?,?,?,?,?)", "C-014", "Nobody told us about the missed visit until the evening.", "2026-11-18", "Resolved 19 Nov. We now message you within an hour of knowing.", 0);
    for (const elder of ["amma", "abba"]) this.run("INSERT INTO card_views (elder, at, place) VALUES (?,?,?)", elder, elder === "amma" ? "2026-11-28T11:20" : "2026-11-28T11:22", "Dhaka. Rumana testing the new card");

    for (const [at, who, what] of [
      ["2026-11-28T11:15", "Rumana Akter", "Recorded consent: emergency page, witnessed"],
      ["2026-12-02T11:05", "Rumana Akter", "Opened Rahman visit offline"],
      ["2026-12-02T15:10", "Nasrin Sultana", "Approved Rahman visit report"],
    ])
      this.audit(at, who, what);
  }
}
