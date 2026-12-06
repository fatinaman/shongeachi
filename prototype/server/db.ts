/*
  The database: PostgreSQL (Supabase in the cloud, set by DATABASE_URL). The tests use PGlite, the same
  Postgres running inside Node. Money is stored as integer paisa. History and the audit log can
  only be added to (SRS 7.3). Uploaded files are kept in the database, so the server keeps no state on disk.
*/
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import type { Role } from "../src/data/rules.ts";
import { CHOWDHURY, CHOWDHURY_ITEMS, CHOWDHURY_LEDGER } from "../src/data/chowdhury.ts";
import { ITEMS, LEDGER, RAHMAN } from "../src/data/seed.ts";
import { ELDERS_PER_FAMILY, type ApplicationData, type CompanionProfile } from "../src/data/companions.ts";
import type { CareItem, CarerAdmin, Cycle, Draft, ElderId, FamilyAdmin, FamilyChoice, FamilyProfile, LedgerLine } from "../src/data/types.ts";
import { MIGRATIONS } from "./migrations.ts";
import { hashPassword } from "./passwords.ts";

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

/**
 * pg's pool, for Supabase, Neon or any Postgres. Supabase signs its database certificates with
 * its own root (server/supabase-ca.pem, "Supabase Root 2021 CA"), so for a supabase.com address
 * that root is trusted and the certificate is still checked in full.
 */
export function postgres(url: string): Driver {
  const supabase = /@[^/]*\.supabase\.com[:/]/.test(url);
  // pg treats sslmode=require as verify-full already; saying so keeps that and stops its warning.
  const connectionString = supabase
    ? url.replace(/([?&])sslmode=[^&]*&?/, "$1").replace(/[?&]$/, "")
    : url.replace(/([?&]sslmode=)(require|prefer|verify-ca)\b/, "$1verify-full");
  const ssl = supabase ? { ca: readFileSync(join(import.meta.dirname, "supabase-ca.pem"), "utf8"), rejectUnauthorized: true } : undefined;
  const pool = new pg.Pool({
    connectionString,
    ssl,
    max: Number(process.env.DATABASE_POOL_SIZE) || 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (error) => console.error("[db]", error.message));
  const run =
    (client: pg.Pool | pg.PoolClient): Query =>
    async (sql, values) => {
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

export const USERS: { id: string; name: string; contact: string; role: Role; title: string; profile?: CompanionProfile }[] = [
  { id: "nadia", name: "Nadia Rahman", contact: "nadia@example.com", role: "owner", title: "Daughter in Toronto, owner" },
  { id: "tanvir", name: "Tanvir Rahman", contact: "tanvir@example.com", role: "member", title: "Son in Dubai, member" },
  { id: "shirin", name: "Shirin Karim", contact: "shirin@example.com", role: "viewer", title: "Aunt, viewer" },
  { id: "farhan", name: "Farhan Chowdhury", contact: "farhan@example.com", role: "owner", title: "Son in London, owner" },
  {
    id: "rumana",
    name: "Rumana Akter",
    contact: "rumana@example.com",
    role: "carer",
    title: "Care manager",
    profile: {
      phone: "+880 1396-203929",
      checks: "ID and two references checked. Police verification received.",
      level: "senior",
      joined: "2021-03-01",
      nid: "1990123456789",
      dob: "1988-06-12",
      gender: "Woman",
      address: "House 12, Road 4, Lalmatia, Dhaka (sample address)",
      area: "Lalmatia",
      languages: ["Bangla", "English"],
      education: "Diploma in nursing or health",
      background: "Eight years as a ward assistant at a private hospital in Dhanmondi, then home care for two families before joining. (Sample.)",
      priorYears: 8,
      skills: ["First aid", "Caregiver or nursing training", "Dementia care", "Diabetes and blood pressure checks", "Hospital admissions and paperwork"],
      availability: "Full time",
      emergencyContact: { name: "Kamal Hossain (husband)", phone: "+880 1377-382519" },
    },
  },
  {
    id: "shahana",
    name: "Shahana Parvin",
    contact: "shahana@example.com",
    role: "carer",
    title: "Care manager",
    profile: {
      phone: "+880 1824-202587",
      checks: "ID and two references checked. Police verification received.",
      level: "experienced",
      joined: "2024-02-15",
      nid: "5512345678",
      dob: "1993-01-20",
      gender: "Woman",
      address: "Flat 3B, Road 2, Mohammadpur, Dhaka (sample address)",
      area: "Mohammadpur",
      languages: ["Bangla"],
      education: "Higher secondary (HSC)",
      background: "Three years caring for her grandmother after a stroke, then a caregiver course. (Sample.)",
      priorYears: 3,
      skills: ["First aid", "Stroke or bedridden care", "Helping someone walk or move safely"],
      availability: "Full time",
      emergencyContact: { name: "Rina Parvin (sister)", phone: "+880 1488-461072" },
    },
  },
  { id: "imran", name: "Imran", contact: "imran@example.com", role: "desk", title: "Desk operator" },
  { id: "nasrin", name: "Nasrin Sultana", contact: "nasrin@example.com", role: "lead", title: "Care lead (nurse)" },
  { id: "admin", name: "Administrator", contact: "admin@example.com", role: "admin", title: "Administrator" },
  // Test accounts for whoever is checking the prototype (see README, "Testing the prototype").
  { id: "testuser", name: "Test User", contact: "user@test.com", role: "owner", title: "Test account: family user (owner)" },
  {
    id: "testcompanion",
    name: "Test Companion",
    contact: "companion@test.com",
    role: "carer",
    title: "Test account: companion (care manager)",
    profile: {
      phone: "+880 1756-283537",
      checks: "Test account. Nothing was checked.",
      level: "novice",
      joined: "2026-12-01",
      area: "Dhanmondi",
      languages: ["Bangla", "English"],
      priorYears: 0,
      skills: ["First aid"],
      availability: "Part time",
    },
  },
];

/** The password of every sample and test account (demo mode only). Written in the README. */
export const SAMPLE_PASSWORD = "Shongeachi@2026";
/** Hashed once per server start, not on every demo reset. */
const seedHashes: Record<string, Promise<string>> = {};

type SampleFamily = { id: string; profile: FamilyProfile; items: CareItem[]; ledger: LedgerLine[]; members: string[]; companions: [string, boolean, string][] };
/** Who belongs to which sample family, and which companions serve it. Rumana and Shahana serve both. */
const SAMPLE_FAMILIES: SampleFamily[] = [
  {
    id: "rahman",
    profile: RAHMAN,
    items: ITEMS,
    ledger: LEDGER,
    members: ["nadia", "tanvir", "shirin", "testuser"],
    companions: [
      ["rumana", true, "2026-10-01"],
      ["shahana", false, "2026-10-01"],
      ["testcompanion", false, "2026-12-01"],
    ],
  },
  {
    id: "chowdhury",
    profile: CHOWDHURY,
    items: CHOWDHURY_ITEMS,
    ledger: CHOWDHURY_LEDGER,
    members: ["farhan"],
    companions: [
      ["rumana", true, "2026-09-01"],
      ["shahana", false, "2026-09-01"],
      ["testcompanion", false, "2026-12-01"],
    ],
  },
];

/** Staff who work with every family, one at a time. */
export const ALL_FAMILIES_ROLES: Role[] = ["desk", "lead", "admin"];

/** What a new family starts with. */
export const DEFAULT_SETTINGS = {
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

/** The tables `reset()` empties. Families are deleted after, which empties the rest. */
const DATA_TABLES = [
  "history",
  "care_items",
  "ledger",
  "medicines",
  "drafts",
  "documents",
  "questions",
  "pauses",
  "complaints",
  "invites",
  "visit_records",
  "media",
  "locations",
  "staff_requests",
  "received",
  "card_views",
  "desk_steps",
  "desk_closed",
  "leads",
  "applications",
  "bookings",
  "audit",
  "settings",
];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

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
   * Connects and brings the tables up to date. `sample` adds the sample families, staff and test
   * accounts to a database that has no families yet (demo mode and `npm run seed`).
   */
  static async open(driver: Driver, { secret, sample }: { secret?: string; sample: boolean }) {
    await migrate(driver);
    const store = new Store(driver, Buffer.alloc(0));
    store.secret = secret ? Buffer.from(secret, "utf8") : await store.storedSecret();
    if (sample)
      await store.transaction(async () => {
        await store.seedUsers();
        if (!(await store.one("SELECT 1 FROM families LIMIT 1"))) await store.seedData();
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

  /* ---------- Families and who may open them ---------- */

  /** The families this person may open, in a fixed order. A companion's main families come first. */
  async familiesFor(user: { id: string; role: Role }): Promise<FamilyChoice[]> {
    type Row = { id: string; name: string; profile: string; main: boolean | null };
    const rows = ALL_FAMILIES_ROLES.includes(user.role)
      ? await this.all<Row>("SELECT id, name, profile, NULL AS main FROM families ORDER BY n")
      : user.role === "carer"
        ? await this.all<Row>(
            "SELECT f.id, f.name, f.profile, a.main FROM carer_assignments a JOIN families f ON f.id = a.family_id WHERE a.user_id = ? ORDER BY a.main DESC, f.n",
            user.id,
          )
        : await this.all<Row>(
            "SELECT f.id, f.name, f.profile, NULL AS main FROM family_members m JOIN families f ON f.id = m.family_id WHERE m.user_id = ? ORDER BY f.n",
            user.id,
          );
    return rows.map((r) => {
      const profile = JSON.parse(r.profile) as FamilyProfile;
      const next = profile.visits.filter((v) => v.status === "scheduled").sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
      return {
        id: r.id,
        name: r.name,
        area: areaOf(profile.family.home),
        ...(r.main === null ? {} : { companion: r.main ? ("main" as const) : ("backup" as const) }),
        ...(next ? { nextVisit: `${next.date}T${next.time}` } : {}),
      };
    });
  }

  /** Whether this person may open this family. */
  async canOpen(user: { id: string; role: Role }, family: string) {
    return (await this.familiesFor(user)).some((f) => f.id === family);
  }

  /** A family's profile, with its companions as they are linked now. */
  async profile(family: string): Promise<FamilyProfile> {
    const row = await this.one<{ profile: string }>("SELECT profile FROM families WHERE id = ?", family);
    if (!row) throw new Error("No such family");
    const profile = JSON.parse(row.profile) as FamilyProfile;
    const companions = await this.all<{ name: string; main: boolean; since: string; profile: string }>(
      "SELECT u.name, a.main, a.since, u.profile FROM carer_assignments a JOIN users u ON u.id = a.user_id WHERE a.family_id = ? AND NOT u.disabled ORDER BY a.main DESC, a.since, u.name",
      family,
    );
    const contact = (c: (typeof companions)[number], role: string, since: string) => {
      const extra = JSON.parse(c.profile) as Partial<CompanionProfile>;
      return {
        name: c.name,
        role,
        since,
        checks: extra.checks ?? "",
        phone: extra.phone || profile.people.desk.phone,
        level: extra.level ?? "novice",
        joined: extra.joined ?? c.since,
        skills: extra.skills ?? [],
      };
    };
    const main = companions.find((c) => c.main);
    const backup = companions.find((c) => !c.main);
    const month = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1] ?? "";
    profile.people.manager = main
      ? contact(main, "Care manager", `With your family since ${month(main.since)}`)
      : { name: "Not assigned yet", role: "Care manager", since: "We are choosing your care manager", checks: "", phone: profile.people.desk.phone };
    if (backup) profile.people.backup = contact(backup, "Backup care manager", main ? `Covers when ${main.name.split(" ")[0]} is away` : "Covers your family");
    return profile;
  }

  /** Every family with its people, for the office. */
  async familiesForOffice(): Promise<FamilyAdmin[]> {
    const families = await this.all<{ id: string; name: string; profile: string }>("SELECT id, name, profile FROM families ORDER BY n");
    const members = await this.all<{ family_id: string; id: string; name: string; contact: string; role: string }>(
      "SELECT m.family_id, u.id, u.name, u.contact, u.role FROM family_members m JOIN users u ON u.id = m.user_id ORDER BY u.name",
    );
    const companions = await this.all<{ family_id: string; id: string; name: string; main: boolean; since: string }>(
      "SELECT a.family_id, u.id, u.name, a.main, a.since FROM carer_assignments a JOIN users u ON u.id = a.user_id ORDER BY a.main DESC, u.name",
    );
    const settings = await this.all<{ family_id: string; key: string; value: string }>(
      "SELECT family_id, key, value FROM settings WHERE key IN ('plan', 'cycle', 'medicinesChanged')",
    );
    const setting = <T>(family: string, key: string, fallback: T) => {
      const row = settings.find((s) => s.family_id === family && s.key === key);
      return row ? (JSON.parse(row.value) as T) : fallback;
    };
    const visits = await this.all<{ family_id: string; n: number; last: string }>(
      "SELECT family_id, count(*)::int AS n, max(saved_at) AS last FROM visit_records GROUP BY family_id",
    );
    return families.map((f) => ({
      id: f.id,
      name: f.name,
      city: (JSON.parse(f.profile) as FamilyProfile).family.city,
      plan: setting(f.id, "plan", DEFAULT_SETTINGS.plan),
      cycle: setting<Cycle>(f.id, "cycle", "monthly"),
      medicinesChanged: setting(f.id, "medicinesChanged", ""),
      profile: JSON.parse(f.profile) as FamilyProfile,
      visits: visits.find((v) => v.family_id === f.id)?.n ?? 0,
      lastVisit: visits.find((v) => v.family_id === f.id)?.last ?? "",
      members: members.filter((m) => m.family_id === f.id).map((m) => ({ id: m.id, name: m.name, contact: m.contact, role: m.role })),
      companions: companions.filter((c) => c.family_id === f.id).map((c) => ({ id: c.id, name: c.name, main: c.main, since: c.since })),
    }));
  }

  /** Every active companion with their record and families, for the office; or one, for themself. */
  async carersForOffice(only?: string): Promise<CarerAdmin[]> {
    const carers = await this.all<{ id: string; name: string; contact: string; username: string | null; profile: string; created_at: Date }>(
      `SELECT id, name, contact, username, profile, created_at FROM users WHERE role = 'carer' AND NOT disabled ${only ? "AND id = ?" : ""} ORDER BY name`,
      ...(only ? [only] : []),
    );
    const links = await this.all<{ user_id: string; id: string; name: string; main: boolean }>(
      "SELECT a.user_id, f.id, f.name, a.main FROM carer_assignments a JOIN families f ON f.id = a.family_id ORDER BY a.main DESC, f.n",
    );
    return carers.map((c) => {
      const families = links.filter((l) => l.user_id === c.id).map((l) => ({ id: l.id, name: l.name, main: l.main }));
      return {
        id: c.id,
        name: c.name,
        contact: c.contact,
        username: c.username ?? "",
        profile: companionProfile(c.profile, new Date(c.created_at).toISOString().slice(0, 10)),
        families,
        elders: families.filter((f) => f.main).length * ELDERS_PER_FAMILY,
      };
    });
  }

  /** Adds a family with its starting settings and emergency cards. Medicines are kept in their own table. */
  async createFamily(id: string, profile: FamilyProfile, settings: Partial<typeof DEFAULT_SETTINGS> = {}) {
    const elders = { amma: { ...profile.elders.amma, medicines: [] }, abba: { ...profile.elders.abba, medicines: [] } };
    await this.run("INSERT INTO families (id, name, profile) VALUES (?,?,?)", id, profile.family.name, JSON.stringify({ ...profile, elders }));
    for (const [key, value] of Object.entries({ ...DEFAULT_SETTINGS, ...settings })) await this.set(id, key, value);
    for (const elder of ["amma", "abba"] as const) await this.registerCard(id, elder, 1);
  }

  /** Links a companion to a family. A new main companion replaces the old one, who stays on as backup. */
  async assignCarer(family: string, userId: string, main: boolean, since: string) {
    if (main) await this.run("UPDATE carer_assignments SET main = false WHERE family_id = ? AND main AND user_id <> ?", family, userId);
    await this.run(
      "INSERT INTO carer_assignments (family_id, user_id, main, since) VALUES (?,?,?,?) ON CONFLICT (family_id, user_id) DO UPDATE SET main = excluded.main",
      family,
      userId,
      main,
      since,
    );
  }

  /* ---------- Settings, cards and records of one family ---------- */

  async setting<T>(family: string, key: string): Promise<T> {
    const row = await this.one<{ value: string }>("SELECT value FROM settings WHERE family_id = ? AND key = ?", family, key);
    return (row ? JSON.parse(row.value) : DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS]) as T;
  }
  async settings(family: string) {
    const rows = await this.all<{ key: string; value: string }>("SELECT key, value FROM settings WHERE family_id = ?", family);
    return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)])) } as typeof DEFAULT_SETTINGS & Record<string, unknown>;
  }
  async set(family: string, key: string, value: unknown) {
    await this.run(
      "INSERT INTO settings (family_id, key, value) VALUES (?, ?, ?) ON CONFLICT (family_id, key) DO UPDATE SET value = excluded.value",
      family,
      key,
      JSON.stringify(value),
    );
  }

  /*
    NFR-14: the code on a card is 128 bits that cannot be guessed. It is derived from a secret
    that stays on the server. Only its hash is stored, to find the family when the card is opened.
  */
  cardToken(family: string, elder: ElderId, version: number) {
    return createHmac("sha256", this.secret).update(`card:${family}:${elder}:${version}`).digest("base64url").slice(0, 22);
  }
  async registerCard(family: string, elder: ElderId, version: number) {
    await this.run(
      "INSERT INTO cards (token_hash, family_id, elder, version) VALUES (?,?,?,?) ON CONFLICT (token_hash) DO NOTHING",
      sha(this.cardToken(family, elder, version)),
      family,
      elder,
      version,
    );
  }
  /** The family and parent a card code belongs to, if it is the current card. */
  async findCard(token: string) {
    const card = await this.one<{ family_id: string; elder: ElderId; version: number }>(
      "SELECT family_id, elder, version FROM cards WHERE token_hash = ?",
      sha(token),
    );
    if (!card) return null;
    const current = (await this.setting<Record<ElderId, number>>(card.family_id, "cardVersion"))[card.elder];
    return current === card.version ? { family: card.family_id, elder: card.elder } : null;
  }

  async saveItem(family: string, item: CareItem, position?: number) {
    const { id, elder, kind, state, due, vendorCost, fee, history: _history, ...rest } = item;
    const at =
      position ??
      (await this.one<{ p: number }>("SELECT position AS p FROM care_items WHERE family_id = ? AND id = ?", family, id))?.p ??
      (await this.first(family, "care_items"));
    await this.run(
      `INSERT INTO care_items (family_id, id, elder, kind, state, due, vendor_paisa, fee_paisa, data, position) VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT (family_id, id) DO UPDATE SET state = excluded.state, due = excluded.due, vendor_paisa = excluded.vendor_paisa, fee_paisa = excluded.fee_paisa, data = excluded.data`,
      family,
      id,
      elder,
      kind,
      state,
      due,
      paisa(vendorCost),
      paisa(fee),
      JSON.stringify(rest),
      at,
    );
  }

  /** A position before everything already in the table, so new rows are listed first. */
  async first(family: string, table: "care_items" | "ledger" | "complaints") {
    return (await this.one<{ p: number }>(`SELECT COALESCE(MIN(position), 0) - 1 AS p FROM ${table} WHERE family_id = ?`, family))!.p;
  }

  async addHistory(family: string, itemId: string, at: string, who: string, what: string) {
    await this.run("INSERT INTO history (family_id, item_id, at, who, what) VALUES (?,?,?,?,?)", family, itemId, at, who, what);
  }

  async addLedger(family: string, line: LedgerLine, position?: number) {
    await this.run(
      "INSERT INTO ledger (family_id, id, date, what, elder, vendor_paisa, fee_paisa, approved_by, receipt, no_receipt, position) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      family,
      line.id,
      line.date,
      line.what,
      line.elder,
      paisa(line.vendorCost),
      paisa(line.fee),
      line.approvedBy,
      line.receipt ? JSON.stringify(line.receipt) : null,
      line.noReceipt ?? null,
      position ?? (await this.first(family, "ledger")),
    );
  }

  async audit(at: string, who: string, what: string, family: string | null = null) {
    await this.run("INSERT INTO audit (at, who, what, family_id) VALUES (?,?,?,?)", at, who, what, family);
  }

  /** Demo mode only: puts the sample families back. Accounts and sessions stay, so nobody is signed out. */
  async reset() {
    await this.transaction(async () => {
      // The append-only rule on the audit log lets this one transaction through.
      await this.run("SELECT set_config('app.allow_reset', 'on', true)");
      await this.run(`TRUNCATE ${DATA_TABLES.join(", ")} RESTART IDENTITY`);
      // Deleted, not truncated: sessions keep going, with no family chosen.
      await this.run("DELETE FROM families");
      await this.seedUsers();
      await this.seedData();
    });
  }

  /** Removes sign-in codes and sessions nobody can use any more. */
  async sweep(idleMs: number) {
    await this.run("DELETE FROM login_codes WHERE expires_at < ?", Date.now());
    await this.run("DELETE FROM login_links WHERE expires_at < ?", Date.now());
    await this.run("DELETE FROM sessions WHERE seen_at < ?", Date.now() - idleMs);
    // A parent's phone stays signed in for 180 days of not being used (parents.ts).
    await this.run("DELETE FROM parent_sessions WHERE seen_at < ?", Date.now() - 180 * 24 * 60 * 60_000);
  }

  /**
   * Adds any sample or test account that is missing, with the sample password. Existing rows are
   * left alone, except that one with no password yet gets the sample one.
   */
  async seedUsers() {
    for (const u of USERS) {
      const hash = await (seedHashes[u.id] ??= hashPassword(SAMPLE_PASSWORD));
      await this.run(
        `INSERT INTO users (id, name, contact, role, title, profile, username, password_hash) VALUES (?,?,?,?,?,?,?,?)
         ON CONFLICT (id) DO UPDATE SET password_hash = COALESCE(users.password_hash, excluded.password_hash), username = COALESCE(users.username, excluded.username),
           profile = CASE WHEN users.profile LIKE '%"level"%' THEN users.profile ELSE excluded.profile END`,
        u.id,
        u.name,
        u.contact,
        u.role,
        u.title,
        JSON.stringify(u.profile ?? {}),
        u.id,
        hash,
      );
    }
  }

  /** Two sample applicants: one waiting for an interview, one interviewed and nearly checked. */
  private async seedApplications() {
    const base: Omit<ApplicationData, "name" | "nid" | "dob" | "phone" | "email" | "area" | "background" | "priorYears" | "skills"> = {
      gender: "Woman",
      address: "Dhaka (sample address)",
      languages: ["Bangla"],
      education: "Higher secondary (HSC)",
      availability: "Full time",
      references: [
        { name: "Sample Reference One", relation: "Former employer", phone: "+880 1325-226304" },
        { name: "Sample Reference Two", relation: "Teacher at caregiver course", phone: "+880 1991-279067" },
      ],
      emergencyContact: { name: "Sample Contact", phone: "+880 1640-201102" },
      why: "I looked after my own grandmother and want to do this work properly. (Sample.)",
    };
    const sample: [string, string, ApplicationData, string, Record<string, boolean>, string][] = [
      [
        "AP-1001",
        "interviewed",
        {
          ...base,
          name: "Mariam Begum",
          nid: "1985765432109",
          dob: "1985-09-03",
          phone: "+880 1956-164510",
          email: "mariam.applicant@example.com",
          area: "Mirpur",
          background: "Six years as a home nurse's assistant in Mirpur, two with a stroke patient. (Sample.)",
          priorYears: 6,
          skills: ["First aid", "Caregiver or nursing training", "Stroke or bedridden care", "Helping someone walk or move safely"],
        },
        "2026-12-02T10:00",
        { id: true, references: true, interview: true, police: false },
        "Calm, clear answers. Police clearance applied for on 2 Dec. (Sample.)",
      ],
      [
        "AP-1002",
        "interview",
        {
          ...base,
          name: "Sumaiya Islam",
          nid: "7712345098",
          dob: "1999-04-18",
          phone: "+880 1595-851450",
          email: "sumaiya.applicant@example.com",
          area: "Uttara",
          background: "Just finished a six-month caregiver course. Volunteered at an old people's home in Uttara. (Sample.)",
          priorYears: 0,
          skills: ["First aid", "Caregiver or nursing training"],
        },
        "2026-12-08T12:00",
        {},
        "",
      ],
    ];
    for (const [ref, status, data, interview, checks, notes] of sample)
      await this.run(
        "INSERT INTO applications (id, ref, status, email, interview, data, checks, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        `sample-${ref}`,
        ref,
        status,
        data.email,
        interview,
        JSON.stringify(data),
        JSON.stringify(checks),
        notes,
        "2026-11-30T16:20",
      );
  }

  private async seedData() {
    for (const f of SAMPLE_FAMILIES) {
      await this.createFamily(f.id, f.profile, { check: "received" });
      for (const userId of f.members) await this.run("INSERT INTO family_members (family_id, user_id) VALUES (?,?) ON CONFLICT DO NOTHING", f.id, userId);
      for (const [userId, main, since] of f.companions) await this.assignCarer(f.id, userId, main, since);
      for (const [i, item] of f.items.entries()) {
        await this.saveItem(f.id, item, i);
        for (const h of item.history) await this.addHistory(f.id, item.id, h.at, h.who, h.what);
      }
      for (const [i, line] of f.ledger.entries()) await this.addLedger(f.id, line, i);
      for (const elder of Object.values(f.profile.elders))
        for (const m of elder.medicines)
          await this.run(
            "INSERT INTO medicines (family_id, elder, name, dose, timing, source, confirmed_by) VALUES (?,?,?,?,?,?,?)",
            f.id,
            elder.id,
            m.name,
            m.dose,
            m.timing,
            m.source,
            m.confirmedBy,
          );
    }

    await this.seedApplications();
    // Two companions on duty, near their families, for the office's map.
    for (const [userId, lat, lng, at] of [
      ["rumana", 23.7651, 90.3548, "2026-12-04T09:08"],
      ["shahana", 23.7429, 90.3781, "2026-12-04T08:51"],
    ] as const)
      await this.run("INSERT INTO locations (user_id, lat, lng, accuracy, at) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING", userId, lat, lng, 25, at);

    // The rest of the sample history belongs to the Rahman family.
    const r = "rahman";
    const draft: Draft = {
      id: "d-losartan",
      elder: "amma",
      date: "2026-11-28",
      doctor: "Dr. Haider (sample)",
      patientName: "Rokeya Rahman",
      medicines: [
        { name: "Losartan 50 mg", dose: "1 tablet", timing: "Morning", duration: "Continue", written: "Tab. Losartan 50, 1 + 0 + 0, continue", unclear: false },
      ],
      instructions: [],
      warnings: [],
      image: "",
    };
    await this.run("INSERT INTO drafts (family_id, id, elder, data) VALUES (?,?,?,?)", r, draft.id, draft.elder, JSON.stringify(draft));

    for (const [family, elder, name, date] of [
      [r, "amma", "Prescription, Dr. Haider (sample)", "2026-11-28"],
      [r, "amma", "HbA1c report", "2026-07-14"],
      [r, "abba", "ECG report", "2026-10-14"],
      [r, "abba", "Prescription, cardiologist", "2026-10-14"],
      ["chowdhury", "amma", "Eye examination, right eye", "2026-11-02"],
    ])
      await this.run("INSERT INTO documents (family_id, elder, name, date) VALUES (?,?,?,?)", family, elder, name, date);

    for (const [elder, text] of [
      ["amma", "Is the knee pain a reason to change anything?"],
      ["amma", "Can the night Metformin be taken with dinner?"],
      ["abba", "Should he see a hearing specialist again?"],
    ])
      await this.run("INSERT INTO questions (family_id, elder, text) VALUES (?,?,?)", r, elder, text);

    await this.run("INSERT INTO pauses (family_id, from_date, to_date, reason) VALUES (?,?,?,?)", r, "2026-11-20", "2026-11-22", "Visiting her sister");
    await this.run(
      "INSERT INTO complaints (family_id, id, text, raised, status, position) VALUES (?,?,?,?,?,?)",
      r,
      "C-014",
      "Nobody told us about the missed visit until the evening.",
      "2026-11-18",
      "Resolved 19 Nov. We now message you within an hour of knowing.",
      0,
    );
    for (const elder of ["amma", "abba"])
      await this.run(
        "INSERT INTO card_views (family_id, elder, at, place) VALUES (?,?,?,?)",
        r,
        elder,
        elder === "amma" ? "2026-11-28T11:20" : "2026-11-28T11:22",
        "Dhaka. Rumana testing the new card",
      );

    for (const [at, who, what] of [
      ["2026-11-28T11:15", "Rumana Akter", "Recorded consent: emergency page, witnessed"],
      ["2026-12-02T11:05", "Rumana Akter", "Opened Rahman visit offline"],
      ["2026-12-02T15:10", "Nasrin Sultana", "Approved Rahman visit report"],
    ])
      await this.audit(at, who, what, r);
  }
}

/** A companion's stored record, with what older accounts lack filled in. */
export function companionProfile(json: string, created: string): CompanionProfile {
  const p = JSON.parse(json || "{}") as Partial<CompanionProfile>;
  return { phone: "", checks: "", ...p, level: p.level ?? "novice", joined: p.joined ?? created };
}

/** "Flat 5A, Road 27, Dhanmondi, Dhaka (sample address)" → "Dhanmondi". */
const areaOf = (home: string) =>
  home
    .replace(/\s*\(.*\)$/, "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .at(-2) ?? "";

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
