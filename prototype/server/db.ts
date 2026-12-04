/*
  The database: PostgreSQL (Neon in the cloud, set by DATABASE_URL). The tests use PGlite, the same
  Postgres running inside Node. Money is stored as integer paisa. History and the audit log can
  only be added to (SRS 7.3). Uploaded files are kept in the database, so the server keeps no state on disk.
*/
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, createHmac, randomBytes } from "node:crypto";
import pg from "pg";
import type { Role } from "../src/data/rules.ts";
import { ELDERS, ITEMS, LEDGER } from "../src/data/seed.ts";
import type { CareItem, Draft, ElderId, LedgerLine } from "../src/data/types.ts";
import { MIGRATIONS } from "./migrations.ts";

export type Value = string | number | boolean | null | Buffer;
type Result = { rows: Record<string, unknown>[]; count: number };
type Query = (sql: string, values: Value[]) => Promise<Result>;

/** What the store needs from a database connection: pg's pool, or PGlite in the tests. */
export interface Driver {
  query: Query;
  transaction<T>(work: (query: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

// BIGINT (millisecond times, counts) as plain numbers. They stay far below 2^53.
pg.types.setTypeParser(20, Number);

/** pg's pool, for Neon or any Postgres. Works through Neon's connection pooler. */
export function postgres(url: string): Driver {
  // pg treats sslmode=require as verify-full already; saying so keeps that and stops its warning.
  const connectionString = url.replace(/([?&]sslmode=)(require|prefer|verify-ca)\b/, "$1verify-full");
  const pool = new pg.Pool({ connectionString, max: Number(process.env.DATABASE_POOL_SIZE) || 5, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 });
  pool.on("error", (error) => console.error("[db]", error.message));
  const run = (client: pg.Pool | pg.PoolClient): Query => async (sql, values) => {
    const result = await client.query(sql, values);
    return { rows: result.rows, count: result.rowCount ?? 0 };
  };
  return {
    query: run(pool),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(run(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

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

/** What a new database starts with when it holds no sample data. */
const DEFAULT_SETTINGS = {
  check: "unknown",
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

/** The tables `reset()` empties, children before parents. */
const DATA_TABLES = ["history", "care_items", "ledger", "medicines", "drafts", "documents", "questions", "pauses", "complaints", "invites", "visit_records", "received", "card_views", "desk_steps", "desk_closed", "leads", "audit", "settings"];

export const paisa = (taka: number) => Math.round(taka * 100);
export const sha = (value: string) => createHash("sha256").update(value).digest("hex");
/** SQLite-style `?` placeholders become Postgres `$1, $2...`. No SQL here has a literal question mark. */
const numbered = (sql: string) => {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
};

export class Store {
  private driver: Driver;
  private secret: Buffer;
  /** The open transaction, if this call is inside one. */
  private tx = new AsyncLocalStorage<Query>();

  private constructor(driver: Driver, secret: Buffer) {
    this.driver = driver;
    this.secret = secret;
  }

  /**
   * Connects, brings the tables up to date and, on an empty database, adds the starting settings.
   * `sample` also adds the sample family, staff and test accounts (demo mode and `npm run seed`).
   */
  static async open(driver: Driver, { secret, sample }: { secret?: string; sample: boolean }) {
    await migrate(driver);
    const store = new Store(driver, Buffer.alloc(0));
    store.secret = secret ? Buffer.from(secret, "utf8") : await store.storedSecret();
    await store.transaction(async () => {
      const fresh = !(await store.one("SELECT 1 FROM settings LIMIT 1"));
      if (sample) await store.seedUsers();
      if (fresh) await (sample ? store.seedData() : store.seedSettings());
    });
    return store;
  }

  /*
    Without APP_SECRET (local use), one is made once and kept in the database. A deployment sets
    APP_SECRET, so a copy of the database alone cannot make emergency card codes.
  */
  private async storedSecret() {
    await this.run("INSERT INTO server_secret (id, value) VALUES (1, ?) ON CONFLICT (id) DO NOTHING", randomBytes(32).toString("base64"));
    return Buffer.from((await this.one<{ value: string }>("SELECT value FROM server_secret WHERE id = 1"))!.value, "base64");
  }

  private get query(): Query {
    return this.tx.getStore() ?? this.driver.query;
  }

  async run(sql: string, ...values: Value[]) {
    return { changes: (await this.query(numbered(sql), values)).count };
  }
  async one<T = Record<string, unknown>>(sql: string, ...values: Value[]) {
    return (await this.query(numbered(sql), values)).rows[0] as T | undefined;
  }
  async all<T = Record<string, unknown>>(sql: string, ...values: Value[]) {
    return (await this.query(numbered(sql), values)).rows as T[];
  }

  /**
   * Runs `work` in one transaction. Changes are made one at a time (an advisory lock), like the
   * single writer SQLite had, so every rule check sees the latest data. Nested calls join the outer one.
   */
  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.tx.getStore()) return work();
    return this.driver.transaction(async (query) => {
      await query("SELECT pg_advisory_xact_lock(7401)", []);
      return this.tx.run(query, work);
    });
  }

  close() {
    return this.driver.close();
  }

  async setting<T>(key: string): Promise<T> {
    const row = await this.one<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
    return (row ? JSON.parse(row.value) : DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS]) as T;
  }
  async settings() {
    const rows = await this.all<{ key: string; value: string }>("SELECT key, value FROM settings");
    return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)])) } as typeof DEFAULT_SETTINGS & Record<string, unknown>;
  }
  async set(key: string, value: unknown) {
    await this.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
  }

  /*
    NFR-14: the code on a card is 128 bits that cannot be guessed. It is derived from a secret
    that stays on the server, so the code itself is never written to the database.
  */
  cardToken(elder: ElderId, version: number) {
    return createHmac("sha256", this.secret).update(`card:${elder}:${version}`).digest("base64url").slice(0, 22);
  }

  async saveItem(item: CareItem, position?: number) {
    const { id, elder, kind, state, due, vendorCost, fee, history: _history, ...rest } = item;
    const at = position ?? (await this.one<{ p: number }>("SELECT position AS p FROM care_items WHERE id = ?", id))?.p ?? (await this.first("care_items"));
    await this.run(
      `INSERT INTO care_items (id, elder, kind, state, due, vendor_paisa, fee_paisa, data, position) VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT (id) DO UPDATE SET state = excluded.state, due = excluded.due, vendor_paisa = excluded.vendor_paisa, fee_paisa = excluded.fee_paisa, data = excluded.data`,
      id, elder, kind, state, due, paisa(vendorCost), paisa(fee), JSON.stringify(rest), at,
    );
  }

  /** A position before everything already in the table, so new rows are listed first. */
  async first(table: "care_items" | "ledger" | "complaints") {
    return (await this.one<{ p: number }>(`SELECT COALESCE(MIN(position), 0) - 1 AS p FROM ${table}`))!.p;
  }

  async addHistory(itemId: string, at: string, who: string, what: string) {
    await this.run("INSERT INTO history (item_id, at, who, what) VALUES (?,?,?,?)", itemId, at, who, what);
  }

  async addLedger(line: LedgerLine, position?: number) {
    await this.run(
      "INSERT INTO ledger (id, date, what, elder, vendor_paisa, fee_paisa, approved_by, receipt, no_receipt, position) VALUES (?,?,?,?,?,?,?,?,?,?)",
      line.id, line.date, line.what, line.elder, paisa(line.vendorCost), paisa(line.fee), line.approvedBy,
      line.receipt ? JSON.stringify(line.receipt) : null, line.noReceipt ?? null, position ?? (await this.first("ledger")),
    );
  }

  async audit(at: string, who: string, what: string) {
    await this.run("INSERT INTO audit (at, who, what) VALUES (?,?,?)", at, who, what);
  }

  /** Demo mode only: puts the sample data back. Accounts and sessions stay, so nobody is signed out. */
  async reset() {
    await this.transaction(async () => {
      // The append-only rule on the audit log lets this one transaction through.
      await this.run("SELECT set_config('app.allow_reset', 'on', true)");
      await this.run(`TRUNCATE ${DATA_TABLES.join(", ")} RESTART IDENTITY`);
      await this.seedData();
    });
  }

  /** Removes sign-in codes and sessions nobody can use any more. */
  async sweep(idleMs: number) {
    await this.run("DELETE FROM login_codes WHERE expires_at < ?", Date.now());
    await this.run("DELETE FROM sessions WHERE seen_at < ?", Date.now() - idleMs);
  }

  /** Adds any sample or test account that is missing. Existing rows are left alone. */
  async seedUsers() {
    for (const u of USERS)
      await this.run("INSERT INTO users (id, name, contact, role, title) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING", u.id, u.name, u.contact, u.role, u.title);
  }

  private async seedSettings(settings: Record<string, unknown> = DEFAULT_SETTINGS) {
    for (const [key, value] of Object.entries(settings)) await this.set(key, value);
  }

  private async seedData() {
    await this.seedSettings({ ...DEFAULT_SETTINGS, check: "received" });

    for (const [i, item] of ITEMS.entries()) {
      await this.saveItem(item, i);
      for (const h of item.history) await this.addHistory(item.id, h.at, h.who, h.what);
    }
    for (const [i, line] of LEDGER.entries()) await this.addLedger(line, i);
    for (const elder of Object.values(ELDERS))
      for (const m of elder.medicines)
        await this.run("INSERT INTO medicines (elder, name, dose, timing, source, confirmed_by) VALUES (?,?,?,?,?,?)", elder.id, m.name, m.dose, m.timing, m.source, m.confirmedBy);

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
    await this.run("INSERT INTO drafts (id, elder, data) VALUES (?,?,?)", draft.id, draft.elder, JSON.stringify(draft));

    for (const [elder, name, date] of [
      ["amma", "Prescription, Dr. Haider (sample)", "2026-11-28"],
      ["amma", "HbA1c report", "2026-07-14"],
      ["abba", "ECG report", "2026-10-14"],
      ["abba", "Prescription, cardiologist", "2026-10-14"],
    ])
      await this.run("INSERT INTO documents (elder, name, date) VALUES (?,?,?)", elder, name, date);

    for (const [elder, text] of [
      ["amma", "Is the knee pain a reason to change anything?"],
      ["amma", "Can the night Metformin be taken with dinner?"],
      ["abba", "Should he see a hearing specialist again?"],
    ])
      await this.run("INSERT INTO questions (elder, text) VALUES (?,?)", elder, text);

    await this.run("INSERT INTO pauses (from_date, to_date, reason) VALUES (?,?,?)", "2026-11-20", "2026-11-22", "Visiting her sister");
    await this.run("INSERT INTO complaints (id, text, raised, status, position) VALUES (?,?,?,?,?)", "C-014", "Nobody told us about the missed visit until the evening.", "2026-11-18", "Resolved 19 Nov. We now message you within an hour of knowing.", 0);
    for (const elder of ["amma", "abba"]) await this.run("INSERT INTO card_views (elder, at, place) VALUES (?,?,?)", elder, elder === "amma" ? "2026-11-28T11:20" : "2026-11-28T11:22", "Dhaka. Rumana testing the new card");

    for (const [at, who, what] of [
      ["2026-11-28T11:15", "Rumana Akter", "Recorded consent: emergency page, witnessed"],
      ["2026-12-02T11:05", "Rumana Akter", "Opened Rahman visit offline"],
      ["2026-12-02T15:10", "Nasrin Sultana", "Approved Rahman visit report"],
    ])
      await this.audit(at, who, what);
  }
}

/** Applies the migrations not yet applied, in order. Several servers starting at once take turns. */
export async function migrate(driver: Driver) {
  await driver.transaction(async (query) => {
    await query("SELECT pg_advisory_xact_lock(7400)", []);
    await query("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())", []);
    const done = new Set((await query("SELECT version FROM schema_migrations", [])).rows.map((r) => Number(r.version)));
    for (const [i, statements] of MIGRATIONS.entries()) {
      if (done.has(i + 1)) continue;
      for (const statement of statements) await query(statement, []);
      await query("INSERT INTO schema_migrations (version) VALUES ($1)", [i + 1]);
    }
  });
}
