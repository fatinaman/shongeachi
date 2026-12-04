/*
  Every change anyone can make, with who may make it and the rules it must pass (NFR-12).
  The screens only ask; nothing is true until it happens here.
*/
import { PLANS, URGENT_ADVANCE_LIMIT } from "../src/data/plans.ts";
import { allergyWarning, drugKey, TRANSITIONS, type Role } from "../src/data/rules.ts";
import { ELDERS, FAMILY, PEOPLE } from "../src/data/seed.ts";
import type { CareItem, CheckState, Draft, ElderId, ItemState, LedgerLine, Receipt } from "../src/data/types.ts";
import { dayMonth, taka } from "../src/lib/format.ts";
import type { Store } from "./db.ts";
import { amount, date, Failure, oneOf, rows, text } from "./http.ts";
import { itemById } from "./state.ts";

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
}

type Input = Record<string, unknown>;
interface Context {
  store: Store;
  user: User;
  /** Dhaka time, "2026-12-04T09:14". In demo mode, the fixed demo day. */
  now: string;
}
interface Action {
  roles: Role[];
  run: (context: Context, input: Input) => Promise<void>;
}

const ELDER_IDS = ["amma", "abba"] as const;
const KINDS = ["medicine", "test", "appointment", "home", "repair", "errand"] as const;
const CHECKS: readonly CheckState[] = ["received", "waiting", "missed", "unknown"];
const today = (now: string) => now.slice(0, 10);
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** The first day of next month, when a plan period renews. */
const renewal = (now: string) => {
  const [y, m] = today(now).split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
};

const elderOf = (v: unknown): ElderId => oneOf(v, ELDER_IDS);
const total = (item: CareItem) => item.vendorCost + item.fee;

async function findItem(store: Store, id: unknown) {
  const item = await itemById(store, text(id, 80));
  if (!item) throw new Failure(404, "We can't find that item");
  return item;
}

/** Moves an item along, only by the changes the state machine allows (FR-11). */
async function move({ store, user, now }: Context, item: CareItem, to: ItemState, what: string, extra: Partial<CareItem> = {}) {
  if (!TRANSITIONS[item.state].includes(to)) throw new Failure(409, "That item has already moved on. Refresh and try again.");
  const next: CareItem = { ...item, ...extra, state: to };
  await store.saveItem(next);
  await store.addHistory(item.id, now, user.name, what);
  await store.audit(now, user.name, `${item.title}: ${what}`);
  // Money is written to the ledger when it is spent, not when it is approved.
  if (to === "paid" && total(next) > 0 && !(await store.one("SELECT 1 FROM ledger WHERE id = ?", `l-${item.id}`))) {
    const limits = await store.setting<Record<ElderId, number>>("limits");
    await store.addLedger({
      id: `l-${item.id}`,
      date: today(now),
      what: next.title,
      elder: next.elder,
      vendorCost: next.vendorCost,
      fee: next.fee,
      approvedBy: total(next) > limits[next.elder] ? FAMILY.owner : "Within limit",
      noReceipt: "No receipt attached yet.",
    });
  }
}

async function requireNotCancelled(store: Store) {
  if (await store.setting<boolean>("cancelled")) throw new Failure(409, "The plan is cancelled. Keep it running first.");
}

/** A transcribed receipt sent with an expense: kept only if every part is sensible. */
function receiptOf(value: unknown, paid: number): Receipt | undefined {
  if (!value || typeof value !== "object") return undefined;
  const r = value as Input;
  const lines = rows(r.lines).map((l) => ({ label: text(l.label, 80), amount: Math.round(Number(l.amount)) || 0 })).filter((l) => l.label && l.amount);
  // The family must see lines that add up to what was paid.
  const gap = paid - lines.reduce((sum, l) => sum + l.amount, 0);
  if (gap) lines.push({ label: lines.length ? "Not in the lines read (discount, tax or other)" : "Amount paid", amount: gap });
  const at = text(r.at, 10);
  return {
    vendor: text(r.vendor, 80) || "Vendor name not read",
    number: text(r.number, 40),
    at: /^\d{4}-\d{2}-\d{2}$/.test(at) ? at : "",
    lines,
    readBy: text(r.readBy, 60) || undefined,
  };
}

const draftMedicine = (m: Input) => ({
  name: text(m.name, 90),
  dose: text(m.dose, 60),
  timing: text(m.timing, 120),
  duration: text(m.duration, 40),
  written: text(m.written, 160),
  unclear: m.unclear === true,
});

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const ACTIONS: Record<string, Action> = {
  /* ---------- Care items and money ---------- */
  "item.ask": {
    roles: ["owner", "member"],
    async run({ store, user, now }, input) {
      const title = text(input.title, 80, "Say what you need.");
      const due = date(input.due, "Choose a date, today or later.");
      if (due < today(now)) throw new Failure(400, "Choose a date, today or later.");
      const id = text(input.id, 60, "The request could not be understood.");
      if (await itemById(store, id)) return;
      await store.saveItem({
        id,
        elder: elderOf(input.elder),
        kind: oneOf(input.kind, KINDS),
        title,
        detail: text(input.detail, 1000) || title,
        state: "proposed",
        due,
        owner: PEOPLE.manager.name,
        source: "Your request, today",
        vendorCost: 0,
        fee: 0,
        feeNote: "",
        hours: 0,
        elderNote: "",
        awaitingQuote: true,
        history: [],
      });
      await store.addHistory(id, now, user.name, "Asked for help.");
      await store.audit(now, user.name, `${title}: Asked for help.`);
    },
  },
  "item.quote": {
    roles: ["carer"],
    async run({ store, user, now }, input) {
      const item = await findItem(store, input.id);
      if (!item.awaitingQuote) throw new Failure(409, "That item has already moved on. Refresh and try again.");
      const vendorCost = amount(input.vendorCost, "Enter the vendor price.");
      const fee = amount(input.fee || 0);
      const sum = vendorCost + fee;
      // FR-13: only costs above the family's limit wait for approval.
      const limit = (await store.setting<Record<ElderId, number>>("limits"))[item.elder];
      const within = sum <= limit;
      await store.saveItem({ ...item, vendorCost, fee, awaitingQuote: false, feeNote: fee ? "Charged on your next invoice" : "Covered by your plan", state: within ? "approved" : item.state });
      await store.addHistory(item.id, now, user.name, `Sent the price: ${taka(sum)}.`);
      if (within) await store.addHistory(item.id, now, "Shongeachi", `Within your limit of ${taka(limit)}, so no approval was needed.`);
      await store.audit(now, user.name, `${item.title}: Sent the price: ${taka(sum)}.`);
    },
  },
  "item.approve": {
    roles: ["owner", "member"],
    async run(context, input) {
      const item = await findItem(context.store, input.id);
      if (item.awaitingQuote) throw new Failure(409, "That item has no price yet.");
      await move(context, item, "approved", `Approved ${taka(total(item))}: vendor ${taka(item.vendorCost)}, our fee ${taka(item.fee)}.`);
    },
  },
  "item.decline": {
    roles: ["owner", "member"],
    async run(context, input) {
      const reason = text(input.reason, 300);
      await move(context, await findItem(context.store, input.id), "refused", `Declined${reason ? `: ${reason}` : "."}`, { refusedBy: undefined });
    },
  },
  "item.verify": {
    roles: ["owner", "member"],
    async run(context, input) {
      await move(context, await findItem(context.store, input.id), "verified", "Checked and confirmed.");
    },
  },
  "item.pay": {
    roles: ["carer"],
    async run(context, input) {
      const item = await findItem(context.store, input.id);
      await move(context, item, "paid", `Paid the vendor ${taka(item.vendorCost)}.`);
    },
  },
  "item.book": {
    roles: ["carer"],
    async run(context, input) {
      const item = await findItem(context.store, input.id);
      if (item.awaitingQuote) throw new Failure(409, "That item has no price yet.");
      if (item.state === "approved" && total(item) > 0) throw new Failure(409, "Pay the vendor first.");
      await move(context, item, "arranged", "Booked.");
    },
  },
  "item.done": {
    roles: ["carer"],
    async run(context, input) {
      // FR-15: no completion without evidence.
      const proof = text(input.proof, 300, "Add a short note about the proof first.");
      await move(context, await findItem(context.store, input.id), "done", `Done. Proof: ${proof}`, { proof });
    },
  },
  "expense.add": {
    roles: ["carer"],
    async run({ store, user, now }, input) {
      const clientId = text(input.clientId, 60, "The request could not be understood.");
      // A record saved offline may be sent twice. It is only counted once.
      if (await store.one("SELECT 1 FROM received WHERE client_id = ?", clientId)) return;
      const item = await findItem(store, input.itemId);
      const paid = amount(input.amount, "Choose the item and enter the amount.");
      if (paid <= 0) throw new Failure(400, "Choose the item and enter the amount.");
      const hasReceipt = input.hasReceipt === true;
      const why = text(input.why, 200);
      if (!hasReceipt && !why) throw new Failure(400, "Add a receipt photo, or say why there is none.");
      const advance = input.advance === true;
      const limit = (await store.setting<Record<ElderId, number>>("limits"))[item.elder];
      const approved = item.state === "proposed" ? 0 : total(item);
      // TC-10: above the limit, only the approved amount or a permitted urgent advance gets through.
      if (!advance && paid > limit && paid > approved)
        throw new Failure(409, `More than the family approved, and above their ${taka(limit)} limit. Wait for approval, or record an urgent advance.`);
      if (advance && paid > URGENT_ADVANCE_LIMIT) throw new Failure(409, `An urgent advance can't be more than ${taka(URGENT_ADVANCE_LIMIT)}.`);
      const line: LedgerLine = {
        id: `x-${clientId}`,
        date: today(now),
        what: advance ? `${item.title} (urgent advance)` : item.title,
        elder: item.elder,
        vendorCost: paid,
        fee: 0,
        approvedBy: advance ? "Urgent advance, flagged" : paid > limit ? FAMILY.owner : "Within limit",
        receipt: receiptOf(input.receipt, paid),
        noReceipt: hasReceipt ? "Receipt photo attached." : why,
      };
      await store.run("DELETE FROM ledger WHERE id = ?", `l-${item.id}`);
      await store.addLedger(line);
      await store.run("INSERT INTO received (client_id) VALUES (?)", clientId);
      await store.audit(now, user.name, `Recorded spending of ${taka(paid)}: ${item.title}`);
    },
  },
  "visit.save": {
    roles: ["carer"],
    async run({ store, user, now }, input) {
      const clientId = text(input.clientId, 60, "The request could not be understood.");
      if (await store.one("SELECT 1 FROM visit_records WHERE id = ?", clientId)) return;
      const serious = input.serious === true;
      await store.run(
        "INSERT INTO visit_records (id, saved_at, minutes, serious, answers) VALUES (?,?,?,?,?)",
        clientId, text(input.savedAt, 16) || now, amount(input.minutes || 0), serious, JSON.stringify(input.answers ?? {}).slice(0, 4000),
      );
      await store.audit(now, user.name, serious ? "Sent a visit record with a serious concern" : "Sent a visit record");
    },
  },
  "limits.set": {
    roles: ["owner"],
    async run({ store, user, now }, input) {
      const message = "Enter an amount for each parent. Use 0 to approve everything yourself.";
      const limits = { amma: amount(input.amma, message), abba: amount(input.abba, message) };
      await store.set("limits", limits);
      await store.audit(now, user.name, `Set spending limits: Amma ${taka(limits.amma)}, Abba ${taka(limits.abba)}`);
    },
  },

  /* ---------- Health record ---------- */
  "question.add": {
    roles: ["owner", "member"],
    async run({ store }, input) {
      await store.run("INSERT INTO questions (elder, text) VALUES (?,?)", elderOf(input.elder), text(input.text, 300, "Write your question first."));
    },
  },
  "document.add": {
    roles: ["owner", "member", "carer"],
    async run({ store, user, now }, input) {
      const mime = oneOf(input.mimeType, ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"] as const);
      const data = typeof input.data === "string" ? Buffer.from(input.data, "base64") : Buffer.alloc(0);
      if (!data.length || data.length > 6 * 1024 * 1024) throw new Failure(400, "That file is too large. Use one under 6 MB.");
      const name = text(input.name, 120, "Choose a JPG, PNG, WebP or PDF file.");
      const elder = elderOf(input.elder);
      await store.run("INSERT INTO documents (elder, name, date, mime, body) VALUES (?,?,?,?,?)", elder, name, today(now), mime, data);
      await store.audit(now, user.name, `Added a document to ${ELDERS[elder].name}'s record`);
    },
  },
  "draft.create": {
    roles: ["owner", "member", "carer"],
    async run({ store, user, now }, input) {
      const elder = elderOf(input.elder);
      const documentDate = /^\d{4}-\d{2}-\d{2}$/.test(text(input.date, 10)) ? text(input.date, 10) : "";
      const image = typeof input.image === "string" && input.image.startsWith("data:image/jpeg;base64,") && input.image.length < 700_000 ? input.image : "";
      const draft: Draft = {
        id: `d-${crypto.randomUUID().slice(0, 8)}`,
        elder,
        date: documentDate,
        doctor: text(input.doctor, 80),
        patientName: text(input.patientName, 80),
        medicines: rows(input.medicines).map(draftMedicine).filter((m) => m.name),
        instructions: rows(input.instructions)
          .map((i) => ({ text: text(i.text, 200), kind: oneOf(i.kind, KINDS), due: date(i.due, "Choose a date, today or later.") }))
          .filter((i) => i.text),
        warnings: rows(input.warnings, 10).map((w) => text(w, 300)).filter(Boolean),
        image,
      };
      if (!draft.medicines.length && !draft.instructions.length) throw new Failure(400, "Nothing was kept to send.");
      await store.run("INSERT INTO drafts (id, elder, data) VALUES (?,?,?)", draft.id, elder, JSON.stringify(draft));
      await store.run("INSERT INTO documents (elder, name, date) VALUES (?,?,?)", elder, `Prescription, ${draft.doctor || "doctor not read"}`, draft.date || today(now));
      await store.audit(now, user.name, `Sent a prescription draft for ${ELDERS[elder].name} to the care lead`);
    },
  },
  "draft.discard": {
    roles: ["lead"],
    async run({ store, user, now }, input) {
      const removed = await store.run("DELETE FROM drafts WHERE id = ?", text(input.id, 40));
      if (removed.changes) await store.audit(now, user.name, "Discarded a prescription draft");
    },
  },
  /** FR-47: only here does anything read from a prescription become active, with a named person. */
  "draft.confirm": {
    roles: ["lead"],
    async run(context, input) {
      const { store, user, now } = context;
      const row = await store.one<{ data: string }>("SELECT data FROM drafts WHERE id = ?", text(input.id, 40));
      if (!row) throw new Failure(404, "That draft has already been dealt with.");
      const draft = JSON.parse(row.data) as Draft;
      if (input.checked !== true) throw new Failure(400, "Tick that you have checked it against the paper.");
      const medicines = rows(input.medicines).map(draftMedicine);
      const instructions = rows(input.instructions).map((i) => ({ text: text(i.text, 200), kind: oneOf(i.kind, KINDS), due: date(i.due, "Choose a date, today or later.") }));
      if (medicines.some((m) => !m.name || !m.dose || !m.timing) || instructions.some((i) => !i.text))
        throw new Failure(400, "Fill in the name, dose and timing of each medicine you keep, and a date for each instruction.");
      if (!medicines.length && !instructions.length) throw new Failure(400, "Nothing was kept to confirm.");
      if (input.allergyChecked !== true && medicines.some((m) => allergyWarning(m.name, ELDERS[draft.elder].allergies)))
        throw new Failure(409, "A medicine may clash with the recorded allergy. Confirm it with the doctor, or leave it out.");

      const source = draft.date ? `Prescription, ${dayMonth(draft.date)}` : "Prescription, date not read";
      const active = await store.all<{ n: number; name: string }>("SELECT n, name FROM medicines WHERE elder = ? AND active", draft.elder);
      for (const m of medicines) {
        // A newer line for the same drug replaces the old one. The old one is kept, marked stopped.
        for (const old of active.filter((a) => drugKey(a.name) === drugKey(m.name))) await store.run("UPDATE medicines SET active = false WHERE n = ?", old.n);
        const timing = capital([m.timing, /^continue$/i.test(m.duration) ? "" : m.duration].filter(Boolean).join(", for "));
        await store.run("INSERT INTO medicines (elder, name, dose, timing, source, confirmed_by) VALUES (?,?,?,?,?,?)", draft.elder, m.name, m.dose, timing, source, user.name);
      }

      for (const [i, line] of instructions.entries()) {
        const id = `rx-${draft.id}-${i}`;
        await store.saveItem({
          id,
          elder: draft.elder,
          kind: line.kind,
          title: line.text.length > 60 ? `${line.text.slice(0, 57).trimEnd()}...` : line.text,
          detail: line.text,
          state: "proposed",
          due: line.due,
          owner: PEOPLE.manager.name,
          source: `${source}, confirmed by ${user.name}`,
          vendorCost: 0,
          fee: 0,
          feeNote: "",
          hours: 0,
          elderNote: "",
          awaitingQuote: true,
          history: [],
        });
        await store.addHistory(id, now, user.name, "Checked against the prescription and added.");
      }

      await store.run("DELETE FROM drafts WHERE id = ?", draft.id);
      await store.audit(now, user.name, `Confirmed ${medicines.length} medicines and ${instructions.length} instructions from a prescription`);
      // TC-11: keep a record of what the person changed from what software read.
      for (const m of medicines) {
        const read = draft.medicines.find((r) => r.written === m.written);
        if (!read) continue;
        const was = `${read.name}, ${read.dose}, ${read.timing}`;
        const is = `${m.name}, ${m.dose}, ${m.timing}`;
        if (was !== is) await store.audit(now, user.name, `Corrected "${was}" to "${is}"`);
      }
    },
  },

  /* ---------- Morning call and emergency card ---------- */
  "checkin.save": {
    roles: ["owner", "member"],
    async run({ store, user, now }, input) {
      const deadline = text(input.deadline, 5);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(deadline)) throw new Failure(400, "Choose a deadline time.");
      const grace = Number(oneOf(String(input.grace), ["15", "30", "45", "60"] as const));
      const days = Array.isArray(input.activeDays) && input.activeDays.length === 7 ? input.activeDays.map(Boolean) : null;
      if (!days) throw new Failure(400, "The request could not be understood.");
      await store.set("deadline", deadline);
      await store.set("grace", grace);
      await store.set("activeDays", days);
      await store.audit(now, user.name, "Changed the morning call times");
    },
  },
  "pause.add": {
    roles: ["owner", "member"],
    async run({ store, now }, input) {
      const from = date(input.from, "Choose both dates.");
      const to = date(input.to, "Choose both dates.");
      if (from < today(now)) throw new Failure(400, "A pause can't start in the past.");
      if (to < from) throw new Failure(400, "The end date is before the start date.");
      await store.run("INSERT INTO pauses (from_date, to_date, reason) VALUES (?,?,?)", from, to, text(input.reason, 120) || "Travel");
    },
  },
  "pause.remove": {
    roles: ["owner", "member"],
    async run({ store, now }, input) {
      await store.run("DELETE FROM pauses WHERE id = ? AND to_date >= ?", Number(input.id) || 0, today(now));
    },
  },
  "card.replace": {
    roles: ["owner"],
    async run({ store, user, now }, input) {
      const elder = elderOf(input.elder);
      const versions = await store.setting<Record<ElderId, number>>("cardVersion");
      await store.set("cardVersion", { ...versions, [elder]: versions[elder] + 1 });
      await store.run("DELETE FROM card_views WHERE elder = ?", elder);
      await store.audit(now, user.name, `Replaced ${ELDERS[elder].name}'s emergency card`);
    },
  },

  /* ---------- Plan, family and privacy ---------- */
  "plan.change": {
    roles: ["owner"],
    async run({ store, user, now }, input) {
      await requireNotCancelled(store);
      const next = PLANS.find((p) => p.id === input.plan);
      const plan = await store.setting<string>("plan");
      const current = PLANS.find((p) => p.id === plan)!;
      if (!next || next.id === current.id) throw new Failure(400, "The request could not be understood.");
      // BR-03: upgrades apply at once, downgrades at renewal.
      if (next.price > current.price) {
        await store.set("plan", next.id);
        await store.set("nextPlan", null);
      } else await store.set("nextPlan", next.id);
      await store.audit(now, user.name, `Chose the ${next.name} plan`);
    },
  },
  "plan.stay": {
    roles: ["owner"],
    async run({ store }) {
      await store.set("nextPlan", null);
    },
  },
  "plan.cycle": {
    roles: ["owner"],
    async run({ store }, input) {
      await store.set("cycle", oneOf(input.cycle, ["monthly", "quarterly", "yearly"] as const));
    },
  },
  "plan.pause": {
    roles: ["owner"],
    async run({ store, user, now }) {
      await requireNotCancelled(store);
      await store.set("pausedFrom", renewal(now));
      await store.audit(now, user.name, "Paused the plan from the next renewal");
    },
  },
  "plan.cancel": {
    roles: ["owner"],
    async run({ store, user, now }) {
      await store.set("cancelled", true);
      await store.set("nextPlan", null);
      await store.set("pausedFrom", null);
      await store.audit(now, user.name, "Cancelled the plan");
    },
  },
  "plan.resume": {
    roles: ["owner"],
    async run({ store, user, now }) {
      await store.set("cancelled", false);
      await store.set("pausedFrom", null);
      await store.audit(now, user.name, "Kept the plan running");
    },
  },
  "member.invite": {
    roles: ["owner"],
    async run({ store, user, now }, input) {
      const name = text(input.name, 80, "Enter your name.");
      await store.run("INSERT INTO invites (name, role) VALUES (?,?)", name, oneOf(input.role, ["Member", "Viewer"] as const));
      await store.audit(now, user.name, "Invited a family member");
    },
  },
  "complaint.add": {
    roles: ["owner", "member", "viewer"],
    async run({ store, user, now }, input) {
      const body = text(input.text, 1000, "Write what went wrong first.");
      const count = (await store.one<{ n: number }>("SELECT COUNT(*) AS n FROM complaints"))!.n;
      const id = `C-0${14 + count}`;
      await store.run("INSERT INTO complaints (id, text, raised, status, position) VALUES (?,?,?,?,?)", id, body, today(now), `Received. We resolve or explain by ${dayMonth(addDays(today(now), 5))}.`, await store.first("complaints"));
      await store.audit(now, user.name, `Raised complaint ${id}`);
    },
  },
  "channels.set": {
    roles: ["owner", "member"],
    async run({ store }, input) {
      const channels = { whatsapp: input.whatsapp === true, sms: input.sms === true, email: input.email === true };
      if (!Object.values(channels).some(Boolean)) throw new Failure(409, "Keep at least one way to reach you, so urgent alerts can get through.");
      await store.set("channels", channels);
    },
  },
  "request.note": {
    roles: ["owner", "member"],
    async run({ store, user, now }, input) {
      const what = oneOf(input.what, ["carer", "deletion"] as const);
      await store.audit(now, user.name, what === "carer" ? "Asked for a different care manager" : "Asked for the family's data to be deleted");
    },
  },

  /* ---------- Desk ---------- */
  "desk.record": {
    roles: ["desk"],
    async run({ store, user, now }, input) {
      const caseId = text(input.caseId, 60, "The request could not be understood.");
      if (await store.one("SELECT 1 FROM desk_closed WHERE case_id = ?", caseId)) throw new Failure(409, "That case is already closed.");
      const what = text(input.text, 300, "Write what happened first.");
      await store.run("INSERT INTO desk_steps (case_id, text) VALUES (?,?)", caseId, what);
      await store.audit(now, user.name, `Desk case ${caseId}: ${what}`);
    },
  },
  "desk.close": {
    roles: ["desk"],
    async run({ store, user, now }, input) {
      const caseId = text(input.caseId, 60, "The request could not be understood.");
      const outcome = text(input.outcome, 200, "Choose what happened");
      if (await store.one("SELECT 1 FROM desk_closed WHERE case_id = ?", caseId)) throw new Failure(409, "That case is already closed.");
      await store.run("INSERT INTO desk_closed (case_id, outcome) VALUES (?,?)", caseId, outcome);
      await store.audit(now, user.name, `Closed desk case ${caseId}: ${outcome}`);
    },
  },
};

/** Changes the morning-call situation. Only offered in demo mode. */
export async function setDemoCheck(store: Store, value: unknown) {
  await store.set("check", oneOf(value, CHECKS));
  await store.run("DELETE FROM desk_steps");
  await store.run("DELETE FROM desk_closed");
}

export async function documentFile(store: Store, id: number) {
  const row = await store.one<{ body: Buffer | Uint8Array | null; mime: string | null }>("SELECT body, mime FROM documents WHERE id = ?", id);
  if (!row?.body || !row.mime) throw new Failure(404, "There is no file for this document.");
  return { body: Buffer.from(row.body), mime: row.mime };
}
