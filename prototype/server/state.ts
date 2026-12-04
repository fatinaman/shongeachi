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

function toItem(store: Store, row: ItemRow): CareItem {
  return {
    ...(JSON.parse(row.data) as Omit<CareItem, "id" | "elder" | "kind" | "state" | "due" | "vendorCost" | "fee" | "history">),
    id: row.id,
    elder: row.elder,
    kind: row.kind,
    state: row.state,
    due: row.due,
    vendorCost: row.vendor_paisa / 100,
    fee: row.fee_paisa / 100,
    history: store.all<{ at: string; who: string; what: string }>("SELECT at, who, what FROM history WHERE item_id = ? ORDER BY n", row.id).map((h) => ({ ...h })),
  };
}

export function itemById(store: Store, id: string) {
  const row = store.one<ItemRow>("SELECT * FROM care_items WHERE id = ?", id);
  return row && toItem(store, row);
}

export const listItems = (store: Store) => store.all<ItemRow>("SELECT * FROM care_items ORDER BY position").map((row) => toItem(store, row));

function listLedger(store: Store): LedgerLine[] {
  return store
    .all<{ id: string; date: string; what: string; elder: ElderId; vendor_paisa: number; fee_paisa: number; approved_by: string; receipt: string | null; no_receipt: string | null }>(
      "SELECT * FROM ledger ORDER BY position",
    )
    .map((l) => ({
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

export function medicinesFor(store: Store, elder: ElderId): Medicine[] {
  return store
    .all<{ name: string; dose: string; timing: string; source: string; confirmedBy: string }>(
      "SELECT name, dose, timing, source, confirmed_by AS confirmedBy FROM medicines WHERE elder = ? AND active = 1 ORDER BY n",
      elder,
    )
    .map((m) => ({ ...m }));
}

const perElder = <T>(make: (elder: ElderId) => T) => ({ amma: make("amma"), abba: make("abba") });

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

export function stateFor(store: Store, role: Role | null): ServerState {
  const can = (section: keyof typeof SEES) => role !== null && (SEES[section] as Role[]).includes(role);
  const version = store.setting<Record<ElderId, number>>("cardVersion");
  const family = can("family") || role === "admin";

  return {
    check: store.setting("check"),
    items: can("items") ? listItems(store) : [],
    ledger: can("money") ? listLedger(store) : [],
    limits: store.setting("limits"),
    questions: perElder((e) => (can("health") ? store.all<{ text: string }>("SELECT text FROM questions WHERE elder = ? ORDER BY id", e).map((q) => q.text) : [])),
    drafts: can("health") ? store.all<{ data: string }>("SELECT data FROM drafts ORDER BY rowid").map((d) => JSON.parse(d.data) as Draft) : [],
    medicines: perElder((e) => (can("health") ? medicinesFor(store, e) : [])),
    documents: can("health")
      ? store
          .all<{ id: number; elder: ElderId; name: string; date: string; file: string | null }>("SELECT id, elder, name, date, file FROM documents ORDER BY date DESC, id DESC")
          .map((d) => ({ id: d.id, elder: d.elder, name: d.name, date: d.date, hasFile: Boolean(d.file) }))
      : [],
    cardVersion: version,
    cardTokens: perElder((e) => (can("card") ? store.cardToken(e, version[e]) : "")),
    cardViews: perElder((e) =>
      can("card") ? store.all<{ at: string; place: string }>("SELECT at, place FROM card_views WHERE elder = ? ORDER BY n DESC LIMIT 50", e).map((v) => ({ at: v.at, where: v.place })) : [],
    ),
    deadline: store.setting("deadline"),
    grace: store.setting("grace"),
    activeDays: store.setting("activeDays"),
    pauses: can("checkin") ? store.all<{ id: number; from_date: string; to_date: string; reason: string }>("SELECT * FROM pauses ORDER BY from_date").map((p) => ({ id: p.id, from: p.from_date, to: p.to_date, reason: p.reason })) : [],
    plan: store.setting("plan"),
    nextPlan: family ? store.setting("nextPlan") : null,
    cycle: family ? store.setting("cycle") : "monthly",
    pausedFrom: family ? store.setting("pausedFrom") : null,
    cancelled: family ? store.setting("cancelled") : false,
    complaints: can("family") ? store.all<{ id: string; text: string; raised: string; status: string }>("SELECT id, text, raised, status FROM complaints ORDER BY position").map((c) => ({ ...c })) : [],
    channels: store.setting("channels"),
    invited: can("family") ? store.all<{ name: string; role: string }>("SELECT name, role FROM invites ORDER BY n").map((i) => ({ ...i })) : [],
    records: can("desk")
      ? store.all<{ id: string; saved_at: string; minutes: number; serious: number }>("SELECT id, saved_at, minutes, serious FROM visit_records ORDER BY rowid DESC").map((r) => ({ id: r.id, savedAt: r.saved_at, minutes: r.minutes, serious: Boolean(r.serious) }))
      : [],
    deskResults: can("desk")
      ? store.all<{ case_id: string; text: string }>("SELECT case_id, text FROM desk_steps ORDER BY n").reduce<Record<string, string[]>>((all, s) => {
          (all[s.case_id] ??= []).push(s.text);
          return all;
        }, {})
      : {},
    deskClosed: can("desk") ? Object.fromEntries(store.all<{ case_id: string; outcome: string }>("SELECT case_id, outcome FROM desk_closed").map((c) => [c.case_id, c.outcome])) : {},
    audit: can("office") ? store.all<{ at: string; who: string; what: string }>("SELECT at, who, what FROM audit ORDER BY n DESC LIMIT 100").map((a) => ({ ...a })) : [],
    leads: can("office") ? store.all<{ data: string }>("SELECT data FROM leads ORDER BY n DESC LIMIT 50").map((l) => JSON.parse(l.data)) : [],
  };
}
