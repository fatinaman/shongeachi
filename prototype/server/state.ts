/*
  Reads the database into what the screens show, leaving out whatever the person's role
  may not see (SRS appendix A). Withheld sections are sent empty, never sent and hidden.
*/
import type { Role } from "../src/data/rules.ts";
import type { CareItem, Draft, ElderId, FamilyWork, LedgerLine, Medicine, ServerState } from "../src/data/types.ts";
import { DEFAULT_SETTINGS, type Store } from "./db.ts";
import { listBookings } from "./booking.ts";
import { allMedia, familyMedia } from "./media.ts";
import { companionPositions, sharingSince } from "./locations.ts";
import { listRequests } from "./requests.ts";
import { reportsToCheck, visitReports } from "./reports.ts";
import { listApplications } from "./recruitment.ts";
import { parentCode } from "./parents.ts";

interface ItemRow {
  id: string;
  elder: ElderId;
  kind: CareItem["kind"];
  state: CareItem["state"];
  due: string;
  vendor_paisa: number;
  fee_paisa: number;
  data: string;
}
type History = { at: string; who: string; what: string };

function toItem(row: ItemRow, history: History[]): CareItem {
  return {
    ...(JSON.parse(row.data) as Omit<CareItem, "id" | "elder" | "kind" | "state" | "due" | "vendorCost" | "fee" | "history">),
    id: row.id,
    elder: row.elder,
    kind: row.kind,
    state: row.state,
    due: row.due,
    vendorCost: row.vendor_paisa / 100,
    fee: row.fee_paisa / 100,
    history,
  };
}

export async function itemById(store: Store, family: string, id: string) {
  const row = await store.one<ItemRow>("SELECT * FROM care_items WHERE family_id = ? AND id = ?", family, id);
  return row && toItem(row, await store.all<History>("SELECT at, who, what FROM history WHERE family_id = ? AND item_id = ? ORDER BY n", family, id));
}

/** Every item with its history, in two queries. */
export async function listItems(store: Store, family: string) {
  const rows = await store.all<ItemRow>("SELECT * FROM care_items WHERE family_id = ? ORDER BY position", family);
  const history = await store.all<History & { item_id: string }>("SELECT item_id, at, who, what FROM history WHERE family_id = ? ORDER BY n", family);
  const byItem = new Map<string, History[]>();
  for (const { item_id, ...h } of history) byItem.set(item_id, [...(byItem.get(item_id) ?? []), h]);
  return rows.map((row) => toItem(row, byItem.get(row.id) ?? []));
}

type LedgerRow = {
  id: string;
  family_id: string;
  family_name: string;
  date: string;
  what: string;
  elder: ElderId;
  vendor_paisa: number;
  fee_paisa: number;
  approved_by: string;
  receipt: string | null;
  no_receipt: string | null;
  photo: string | null;
};
// The receipt photo kept for a line, if any.
const LEDGER_COLUMNS = `l.*, f.name AS family_name,
  (SELECT m.id FROM media m WHERE m.family_id = l.family_id AND m.kind = 'receipt' AND m.ref = l.id ORDER BY m.at LIMIT 1) AS photo`;
const ledgerLine = (l: LedgerRow): LedgerLine => ({
  id: l.id,
  date: l.date,
  what: l.what,
  elder: l.elder,
  vendorCost: l.vendor_paisa / 100,
  fee: l.fee_paisa / 100,
  approvedBy: l.approved_by,
  receipt: l.receipt ? JSON.parse(l.receipt) : undefined,
  noReceipt: l.no_receipt ?? undefined,
  photo: l.photo ?? undefined,
});

async function listLedger(store: Store, family: string): Promise<LedgerLine[]> {
  const rows = await store.all<LedgerRow>(
    `SELECT ${LEDGER_COLUMNS} FROM ledger l JOIN families f ON f.id = l.family_id WHERE l.family_id = ? ORDER BY l.position`,
    family,
  );
  return rows.map(ledgerLine);
}

/** Every family's spending, newest first, for the office. */
async function allLedger(store: Store) {
  const rows = await store.all<LedgerRow>(
    `SELECT ${LEDGER_COLUMNS} FROM ledger l JOIN families f ON f.id = l.family_id ORDER BY l.date DESC, f.n, l.position LIMIT 500`,
  );
  return rows.map((l) => ({ ...ledgerLine(l), familyId: l.family_id, family: l.family_name }));
}

export async function medicinesFor(store: Store, family: string, elder: ElderId): Promise<Medicine[]> {
  return store.all<Medicine>(
    `SELECT name, dose, timing, source, confirmed_by AS "confirmedBy" FROM medicines WHERE family_id = ? AND elder = ? AND active ORDER BY n`,
    family,
    elder,
  );
}

const perElder = async <T>(make: (elder: ElderId) => Promise<T>) => {
  const [amma, abba] = await Promise.all([make("amma"), make("abba")]);
  return { amma, abba };
};

/** A companion: the open care items of every family they serve, with each family's limits, so they can work them all from one list. */
export async function companionWork(store: Store, user: { id: string; role: Role }): Promise<FamilyWork[]> {
  const families = await store.familiesFor(user);
  return Promise.all(
    families.map(async (f) => {
      const [profile, settings, items] = await Promise.all([store.profile(f.id), store.settings(f.id), listItems(store, f.id)]);
      return {
        familyId: f.id,
        family: f.name,
        area: f.area,
        elders: { amma: profile.elders.amma.name, abba: profile.elders.abba.name },
        limits: settings.limits,
        items: items.filter((i) => !["verified", "refused", "cancelled"].includes(i.state)),
      };
    }),
  );
}

const SEES = {
  items: ["owner", "member", "viewer", "carer", "desk", "lead"],
  money: ["owner", "member", "carer", "desk", "admin"],
  health: ["owner", "member", "carer", "lead"],
  checkin: ["owner", "member", "viewer", "carer", "desk", "lead"],
  card: ["owner", "member"],
  family: ["owner", "member", "viewer"],
  desk: ["owner", "member", "viewer", "carer", "desk", "lead"],
  office: ["admin"],
} satisfies Record<string, Role[]>;

/**
 * What one person sees of one family. `family` is null when they have none to open (signed out,
 * or not linked to any family yet): then every family section is empty.
 */
export async function stateFor(store: Store, user: { id: string; role: Role } | null, family: string | null): Promise<ServerState> {
  const role = user?.role ?? null;
  const f = family ?? "";
  const can = (section: keyof typeof SEES) => role !== null && family !== null && (SEES[section] as Role[]).includes(role);
  const office = role === "admin";
  const none = async <T>(value: T) => value;
  const s = family ? await store.settings(family) : DEFAULT_SETTINGS;
  const version = s.cardVersion as Record<ElderId, number>;
  const billing = can("family") || (office && family !== null);

  const [
    items,
    ledger,
    questions,
    drafts,
    medicines,
    documents,
    cardViews,
    pauses,
    complaints,
    invited,
    members,
    records,
    deskSteps,
    deskClosed,
    audit,
    leads,
    families,
    profile,
    allFamilies,
    carers,
    account,
    applications,
    bookings,
    media,
    everyMedia,
    everyLedger,
    positions,
    sharing,
    me,
    requests,
    reports,
    toCheck,
    work,
    code,
  ] = await Promise.all([
    can("items") ? listItems(store, f) : none([]),
    can("money") ? listLedger(store, f) : none([]),
    perElder(async (e) =>
      can("health")
        ? (await store.all<{ text: string }>("SELECT text FROM questions WHERE family_id = ? AND elder = ? ORDER BY id", f, e)).map((q) => q.text)
        : [],
    ),
    can("health")
      ? store.all<{ data: string }>("SELECT data FROM drafts WHERE family_id = ? ORDER BY n", f).then((rows) => rows.map((d) => JSON.parse(d.data) as Draft))
      : none([]),
    perElder((e) => (can("health") ? medicinesFor(store, f, e) : none([]))),
    can("health")
      ? store
          .all<{ id: number; elder: ElderId; name: string; date: string; has_file: boolean }>(
            "SELECT id, elder, name, date, body IS NOT NULL AS has_file FROM documents WHERE family_id = ? ORDER BY date DESC, id DESC",
            f,
          )
          .then((rows) => rows.map((d) => ({ id: d.id, elder: d.elder, name: d.name, date: d.date, hasFile: d.has_file })))
      : none([]),
    perElder(async (e) =>
      can("card")
        ? (
            await store.all<{ at: string; place: string }>("SELECT at, place FROM card_views WHERE family_id = ? AND elder = ? ORDER BY n DESC LIMIT 50", f, e)
          ).map((v) => ({ at: v.at, where: v.place }))
        : [],
    ),
    can("checkin")
      ? store
          .all<{ id: number; from_date: string; to_date: string; reason: string }>("SELECT * FROM pauses WHERE family_id = ? ORDER BY from_date", f)
          .then((rows) => rows.map((p) => ({ id: p.id, from: p.from_date, to: p.to_date, reason: p.reason })))
      : none([]),
    can("family")
      ? store.all<{ id: string; text: string; raised: string; status: string }>(
          "SELECT id, text, raised, status FROM complaints WHERE family_id = ? ORDER BY position",
          f,
        )
      : none([]),
    can("family") ? store.all<{ name: string; role: string }>("SELECT name, role FROM invites WHERE family_id = ? ORDER BY n", f) : none([]),
    can("family")
      ? store.all<{ name: string; role: string }>(
          "SELECT u.name, u.role FROM family_members m JOIN users u ON u.id = m.user_id WHERE m.family_id = ? AND NOT u.disabled ORDER BY CASE u.role WHEN 'owner' THEN 0 WHEN 'member' THEN 1 ELSE 2 END, u.name",
          f,
        )
      : none([]),
    can("desk")
      ? store
          .all<{ id: string; saved_at: string; minutes: number; serious: boolean }>(
            "SELECT id, saved_at, minutes, serious FROM visit_records WHERE family_id = ? ORDER BY n DESC",
            f,
          )
          .then((rows) => rows.map((r) => ({ id: r.id, savedAt: r.saved_at, minutes: r.minutes, serious: r.serious })))
      : none([]),
    can("desk") ? store.all<{ case_id: string; text: string }>("SELECT case_id, text FROM desk_steps WHERE family_id = ? ORDER BY n", f) : none([]),
    can("desk") ? store.all<{ case_id: string; outcome: string }>("SELECT case_id, outcome FROM desk_closed WHERE family_id = ?", f) : none([]),
    office ? store.all<{ at: string; who: string; what: string }>("SELECT at, who, what FROM audit ORDER BY n DESC LIMIT 100") : none([]),
    office ? store.all<{ data: string }>("SELECT data FROM leads ORDER BY n DESC LIMIT 50").then((rows) => rows.map((l) => JSON.parse(l.data))) : none([]),
    user ? store.familiesFor(user) : none([]),
    family ? store.profile(family) : none(null),
    office ? store.familiesForOffice() : none([]),
    office ? store.carersForOffice() : none([]),
    user
      ? store
          .one<{ contact: string; username: string | null; has_password: boolean }>(
            "SELECT contact, username, password_hash IS NOT NULL AS has_password FROM users WHERE id = ?",
            user.id,
          )
          .then((a) => (a ? { contact: a.contact, username: a.username ?? "", hasPassword: a.has_password } : null))
      : none(null),
    office ? listApplications(store) : none([]),
    user && (office || role === "owner") ? listBookings(store, user) : none([]),
    family && role ? familyMedia(store, family, role) : none([]),
    office ? allMedia(store) : none([]),
    office ? allLedger(store) : none([]),
    office ? companionPositions(store) : none([]),
    user && role === "carer" ? sharingSince(store, user.id) : none(""),
    user && role === "carer" ? store.carersForOffice(user.id).then((c) => c[0] ?? null) : none(null),
    office ? listRequests(store) : user && role === "carer" ? listRequests(store, user.id) : none([]),
    can("family") ? visitReports(store, f) : none([]),
    role === "lead" ? reportsToCheck(store) : none([]),
    user && role === "carer" ? companionWork(store, user) : none([]),
    can("card") ? parentCode(store, f) : none(""),
  ]);

  return {
    account,
    familyId: family,
    families,
    profile,
    allFamilies,
    carers,
    me,
    requests,
    reports,
    reportsToCheck: toCheck,
    work,
    parentCode: code,
    applications,
    bookings,
    media,
    allMedia: everyMedia,
    allLedger: everyLedger,
    positions,
    sharingSince: sharing,
    check: s.check as ServerState["check"],
    items,
    ledger,
    limits: s.limits,
    questions,
    drafts,
    medicines,
    documents,
    cardVersion: version,
    cardTokens: { amma: can("card") ? store.cardToken(f, "amma", version.amma) : "", abba: can("card") ? store.cardToken(f, "abba", version.abba) : "" },
    cardViews,
    deadline: s.deadline,
    grace: s.grace,
    activeDays: s.activeDays,
    pauses,
    plan: s.plan as ServerState["plan"],
    nextPlan: billing ? (s.nextPlan as ServerState["nextPlan"]) : null,
    cycle: billing ? (s.cycle as ServerState["cycle"]) : "monthly",
    pausedFrom: billing ? s.pausedFrom : null,
    cancelled: billing ? s.cancelled : false,
    complaints,
    channels: s.channels,
    invited,
    members,
    records,
    deskResults: deskSteps.reduce<Record<string, string[]>>((all, step) => {
      (all[step.case_id] ??= []).push(step.text);
      return all;
    }, {}),
    deskClosed: Object.fromEntries(deskClosed.map((c) => [c.case_id, c.outcome])),
    audit,
    leads,
  };
}
