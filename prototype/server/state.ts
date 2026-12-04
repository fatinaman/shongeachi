/*
  Reads the database into what the screens show, leaving out whatever the person's role
  may not see (SRS appendix A). Withheld sections are sent empty, never sent and hidden.
*/
import type { Role } from "../src/data/rules.ts";
import type { CareItem, Draft, ElderId, LedgerLine, Medicine, ServerState } from "../src/data/types.ts";
import type { Store } from "./db.ts";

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

export async function itemById(store: Store, id: string) {
  const row = await store.one<ItemRow>("SELECT * FROM care_items WHERE id = ?", id);
  return row && toItem(row, await store.all<History>("SELECT at, who, what FROM history WHERE item_id = ? ORDER BY n", id));
}

/** Every item with its history, in two queries. */
export async function listItems(store: Store) {
  const rows = await store.all<ItemRow>("SELECT * FROM care_items ORDER BY position");
  const history = await store.all<History & { item_id: string }>("SELECT item_id, at, who, what FROM history ORDER BY n");
  const byItem = new Map<string, History[]>();
  for (const { item_id, ...h } of history) byItem.set(item_id, [...(byItem.get(item_id) ?? []), h]);
  return rows.map((row) => toItem(row, byItem.get(row.id) ?? []));
}

async function listLedger(store: Store): Promise<LedgerLine[]> {
  const rows = await store.all<{ id: string; date: string; what: string; elder: ElderId; vendor_paisa: number; fee_paisa: number; approved_by: string; receipt: string | null; no_receipt: string | null }>(
    "SELECT * FROM ledger ORDER BY position",
  );
  return rows.map((l) => ({
    id: l.id,
    date: l.date,
    what: l.what,
    elder: l.elder,
    vendorCost: l.vendor_paisa / 100,
    fee: l.fee_paisa / 100,
    approvedBy: l.approved_by,
    receipt: l.receipt ? JSON.parse(l.receipt) : undefined,
    noReceipt: l.no_receipt ?? undefined,
  }));
}

export async function medicinesFor(store: Store, elder: ElderId): Promise<Medicine[]> {
  return store.all<Medicine>(
    `SELECT name, dose, timing, source, confirmed_by AS "confirmedBy" FROM medicines WHERE elder = ? AND active ORDER BY n`,
    elder,
  );
}

const perElder = async <T>(make: (elder: ElderId) => Promise<T>) => {
  const [amma, abba] = await Promise.all([make("amma"), make("abba")]);
  return { amma, abba };
};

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

export async function stateFor(store: Store, role: Role | null): Promise<ServerState> {
  const can = (section: keyof typeof SEES) => role !== null && (SEES[section] as Role[]).includes(role);
  const none = async <T>(value: T) => value;
  const s = await store.settings();
  const version = s.cardVersion as Record<ElderId, number>;
  const family = can("family") || role === "admin";

  const [items, ledger, questions, drafts, medicines, documents, cardViews, pauses, complaints, invited, records, deskSteps, deskClosed, audit, leads] = await Promise.all([
    can("items") ? listItems(store) : none([]),
    can("money") ? listLedger(store) : none([]),
    perElder(async (e) => (can("health") ? (await store.all<{ text: string }>("SELECT text FROM questions WHERE elder = ? ORDER BY id", e)).map((q) => q.text) : [])),
    can("health") ? store.all<{ data: string }>("SELECT data FROM drafts ORDER BY n").then((rows) => rows.map((d) => JSON.parse(d.data) as Draft)) : none([]),
    perElder((e) => (can("health") ? medicinesFor(store, e) : none([]))),
    can("health")
      ? store
          .all<{ id: number; elder: ElderId; name: string; date: string; has_file: boolean }>("SELECT id, elder, name, date, body IS NOT NULL AS has_file FROM documents ORDER BY date DESC, id DESC")
          .then((rows) => rows.map((d) => ({ id: d.id, elder: d.elder, name: d.name, date: d.date, hasFile: d.has_file })))
      : none([]),
    perElder(async (e) =>
      can("card") ? (await store.all<{ at: string; place: string }>("SELECT at, place FROM card_views WHERE elder = ? ORDER BY n DESC LIMIT 50", e)).map((v) => ({ at: v.at, where: v.place })) : [],
    ),
    can("checkin")
      ? store.all<{ id: number; from_date: string; to_date: string; reason: string }>("SELECT * FROM pauses ORDER BY from_date").then((rows) => rows.map((p) => ({ id: p.id, from: p.from_date, to: p.to_date, reason: p.reason })))
      : none([]),
    can("family") ? store.all<{ id: string; text: string; raised: string; status: string }>("SELECT id, text, raised, status FROM complaints ORDER BY position") : none([]),
    can("family") ? store.all<{ name: string; role: string }>("SELECT name, role FROM invites ORDER BY n") : none([]),
    can("desk")
      ? store
          .all<{ id: string; saved_at: string; minutes: number; serious: boolean }>("SELECT id, saved_at, minutes, serious FROM visit_records ORDER BY n DESC")
          .then((rows) => rows.map((r) => ({ id: r.id, savedAt: r.saved_at, minutes: r.minutes, serious: r.serious })))
      : none([]),
    can("desk") ? store.all<{ case_id: string; text: string }>("SELECT case_id, text FROM desk_steps ORDER BY n") : none([]),
    can("desk") ? store.all<{ case_id: string; outcome: string }>("SELECT case_id, outcome FROM desk_closed") : none([]),
    can("office") ? store.all<{ at: string; who: string; what: string }>("SELECT at, who, what FROM audit ORDER BY n DESC LIMIT 100") : none([]),
    can("office") ? store.all<{ data: string }>("SELECT data FROM leads ORDER BY n DESC LIMIT 50").then((rows) => rows.map((l) => JSON.parse(l.data))) : none([]),
  ]);

  return {
    check: s.check as ServerState["check"],
    items,
    ledger,
    limits: s.limits,
    questions,
    drafts,
    medicines,
    documents,
    cardVersion: version,
    cardTokens: { amma: can("card") ? store.cardToken("amma", version.amma) : "", abba: can("card") ? store.cardToken("abba", version.abba) : "" },
    cardViews,
    deadline: s.deadline,
    grace: s.grace,
    activeDays: s.activeDays,
    pauses,
    plan: s.plan as ServerState["plan"],
    nextPlan: family ? (s.nextPlan as ServerState["nextPlan"]) : null,
    cycle: family ? (s.cycle as ServerState["cycle"]) : "monthly",
    pausedFrom: family ? s.pausedFrom : null,
    cancelled: family ? s.cancelled : false,
    complaints,
    channels: s.channels,
    invited,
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
