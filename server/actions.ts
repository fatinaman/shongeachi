/*
  Every change anyone can make, with who may make it and the rules it must pass (NFR-12).
  The screens only ask; nothing is true until it happens here.
*/
import { ASSISTANCE, MEMORY, MOBILITY } from "../src/data/booking.ts";
import { PLANS, URGENT_ADVANCE_LIMIT } from "../src/data/plans.ts";
import { allergyWarning, drugKey, TRANSITIONS, type Role } from "../src/data/rules.ts";
import type { CareItem, CheckState, Draft, ElderId, FamilyProfile, ItemState, LedgerLine, Receipt } from "../src/data/types.ts";
import { dayMonth, taka } from "../src/lib/format.ts";
import type { Store } from "./db.ts";
import { amount, date, Failure, oneOf, rows, text } from "./http.ts";
import { checkCapacity } from "./booking.ts";
import { addMedia, fileOf } from "./media.ts";
import { itemById } from "./state.ts";
import { renewParentCode } from "./parents.ts";

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
}

export type Input = Record<string, unknown>;
export interface Context {
  store: Store;
  /** The family this person has open. Every change is to this family's records only. */
  family: string;
  profile: FamilyProfile;
  user: User;
  /** Dhaka time, "2026-12-04T09:14". In demo mode, the fixed demo day. */
  now: string;
  /** Emails someone after the change is saved. Never fails the change. */
  notify?: (to: string, subject: string, body: string) => void;
  /** The site's address, for links in emails. */
  site?: string;
}
interface Action {
  roles: Role[];
  run: (context: Context, input: Input) => Promise<void>;
}
export interface OfficeAction {
  roles: Role[];
  run: (context: Omit<Context, "family" | "profile">, input: Input) => Promise<void>;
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

async function findItem(store: Store, family: string, id: unknown) {
  const item = await itemById(store, family, text(id, 80));
  if (!item) throw new Failure(404, "We can't find that item");
  return item;
}

/** Moves an item along, only by the changes the state machine allows (FR-11). */
async function move({ store, family, profile, user, now }: Context, item: CareItem, to: ItemState, what: string, extra: Partial<CareItem> = {}) {
  if (!TRANSITIONS[item.state].includes(to)) throw new Failure(409, "That item has already moved on. Refresh and try again.");
  const next: CareItem = { ...item, ...extra, state: to };
  await store.saveItem(family, next);
  await store.addHistory(family, item.id, now, user.name, what);
  await store.audit(now, user.name, `${item.title}: ${what}`, family);
  // Money is written to the ledger when it is spent, not when it is approved.
  if (to === "paid" && total(next) > 0 && !(await store.one("SELECT 1 FROM ledger WHERE family_id = ? AND id = ?", family, `l-${item.id}`))) {
    const limits = await store.setting<Record<ElderId, number>>(family, "limits");
    await store.addLedger(family, {
      id: `l-${item.id}`,
      date: today(now),
      what: next.title,
      elder: next.elder,
      vendorCost: next.vendorCost,
      fee: next.fee,
      approvedBy: total(next) > limits[next.elder] ? profile.family.owner : "Within limit",
      noReceipt: "No receipt attached yet.",
    });
  }
}

async function requireNotCancelled(store: Store, family: string) {
  if (await store.setting<boolean>(family, "cancelled")) throw new Failure(409, "The plan is cancelled. Keep it running first.");
}

/** A transcribed receipt sent with an expense: kept only if every part is sensible. */
function receiptOf(value: unknown, paid: number): Receipt | undefined {
  if (!value || typeof value !== "object") return undefined;
  const r = value as Input;
  const lines = rows(r.lines)
    .map((l) => ({ label: text(l.label, 80), amount: Math.round(Number(l.amount)) || 0 }))
    .filter((l) => l.label && l.amount);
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
    async run({ store, family, profile, user, now }, input) {
      const title = text(input.title, 80, "Say what you need.");
      const due = date(input.due, "Choose a date, today or later.");
      if (due < today(now)) throw new Failure(400, "Choose a date, today or later.");
      const id = text(input.id, 60, "The request could not be understood.");
      if (await itemById(store, family, id)) return;
      await store.saveItem(family, {
        id,
        elder: elderOf(input.elder),
        kind: oneOf(input.kind, KINDS),
        title,
        detail: text(input.detail, 1000) || title,
        state: "proposed",
        due,
        owner: profile.people.manager.name,
        source: "Your request, today",
        vendorCost: 0,
        fee: 0,
        feeNote: "",
        hours: 0,
        elderNote: "",
        awaitingQuote: true,
        history: [],
      });
      await store.addHistory(family, id, now, user.name, "Asked for help.");
      await store.audit(now, user.name, `${title}: Asked for help.`, family);
    },
  },
  "item.quote": {
    roles: ["carer"],
    async run({ store, family, user, now }, input) {
      const item = await findItem(store, family, input.id);
      if (!item.awaitingQuote) throw new Failure(409, "That item has already moved on. Refresh and try again.");
      const vendorCost = amount(input.vendorCost, "Enter the vendor price.");
      const fee = amount(input.fee || 0);
      const sum = vendorCost + fee;
      // FR-13: only costs above the family's limit wait for approval.
      const limit = (await store.setting<Record<ElderId, number>>(family, "limits"))[item.elder];
      const within = sum <= limit;
      await store.saveItem(family, {
        ...item,
        vendorCost,
        fee,
        awaitingQuote: false,
        feeNote: fee ? "Charged on your next invoice" : "Covered by your plan",
        state: within ? "approved" : item.state,
      });
      await store.addHistory(family, item.id, now, user.name, `Sent the price: ${taka(sum)}.`);
      if (within) await store.addHistory(family, item.id, now, "Shongeachi", `Within your limit of ${taka(limit)}, so no approval was needed.`);
      await store.audit(now, user.name, `${item.title}: Sent the price: ${taka(sum)}.`, family);
    },
  },
  "item.approve": {
    roles: ["owner", "member"],
    async run(context, input) {
      const item = await findItem(context.store, context.family, input.id);
      if (item.awaitingQuote) throw new Failure(409, "That item has no price yet.");
      await move(context, item, "approved", `Approved ${taka(total(item))}: vendor ${taka(item.vendorCost)}, our fee ${taka(item.fee)}.`);
    },
  },
  "item.decline": {
    roles: ["owner", "member"],
    async run(context, input) {
      const reason = text(input.reason, 300);
      await move(context, await findItem(context.store, context.family, input.id), "refused", `Declined${reason ? `: ${reason}` : "."}`, {
        refusedBy: undefined,
      });
    },
  },
  "item.verify": {
    roles: ["owner", "member"],
    async run(context, input) {
      await move(context, await findItem(context.store, context.family, input.id), "verified", "Checked and confirmed.");
    },
  },
  "item.pay": {
    roles: ["carer"],
    async run(context, input) {
      const item = await findItem(context.store, context.family, input.id);
      await move(context, item, "paid", `Paid the vendor ${taka(item.vendorCost)}.`);
    },
  },
  "item.book": {
    roles: ["carer"],
    async run(context, input) {
      const item = await findItem(context.store, context.family, input.id);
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
      await move(context, await findItem(context.store, context.family, input.id), "done", `Done. Proof: ${proof}`, { proof });
    },
  },
  "expense.add": {
    roles: ["carer"],
    async run({ store, family, profile, user, now }, input) {
      const clientId = text(input.clientId, 60, "The request could not be understood.");
      // A record saved offline may be sent twice. It is only counted once.
      if (await store.one("SELECT 1 FROM received WHERE client_id = ?", clientId)) return;
      const item = await findItem(store, family, input.itemId);
      const paid = amount(input.amount, "Choose the item and enter the amount.");
      if (paid <= 0) throw new Failure(400, "Choose the item and enter the amount.");
      const hasReceipt = input.hasReceipt === true;
      const why = text(input.why, 200);
      if (!hasReceipt && !why) throw new Failure(400, "Add a receipt photo, or say why there is none.");
      const advance = input.advance === true;
      const photo = fileOf(input.photo, "receipt");
      const limit = (await store.setting<Record<ElderId, number>>(family, "limits"))[item.elder];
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
        approvedBy: advance ? "Urgent advance, flagged" : paid > limit ? profile.family.owner : "Within limit",
        receipt: receiptOf(input.receipt, paid),
        noReceipt: hasReceipt ? "Receipt photo attached." : why,
      };
      await store.run("DELETE FROM ledger WHERE family_id = ? AND id = ?", family, `l-${item.id}`);
      await store.addLedger(family, line);
      if (photo)
        await addMedia(store, {
          family,
          kind: "receipt",
          ref: line.id,
          elder: item.elder,
          about: `${line.what}, ${taka(paid)}`,
          by: user.name,
          at: now,
          file: photo,
        });
      await store.run("INSERT INTO received (client_id) VALUES (?)", clientId);
      await store.audit(now, user.name, `Recorded spending of ${taka(paid)}: ${item.title}`, family);
    },
  },
  "visit.save": {
    roles: ["carer"],
    async run({ store, family, user, now }, input) {
      const clientId = text(input.clientId, 60, "The request could not be understood.");
      if (await store.one("SELECT 1 FROM visit_records WHERE id = ?", `${family}:${clientId}`)) return;
      const serious = input.serious === true;
      const voice = fileOf(input.voice, "voice");
      await store.run(
        "INSERT INTO visit_records (family_id, id, saved_at, minutes, serious, answers, carer) VALUES (?,?,?,?,?,?,?)",
        family,
        `${family}:${clientId}`,
        text(input.savedAt, 16) || now,
        amount(input.minutes || 0),
        serious,
        JSON.stringify(input.answers ?? {}).slice(0, 4000),
        user.name,
      );
      if (voice)
        await addMedia(store, {
          family,
          kind: "voice",
          ref: `${family}:${clientId}`,
          elder: "",
          about: `Visit on ${dayMonth((text(input.savedAt, 16) || now).slice(0, 10))}, ${user.name}`,
          by: user.name,
          at: now,
          file: voice,
        });
      await store.audit(now, user.name, serious ? "Sent a visit record with a serious concern" : "Sent a visit record", family);
    },
  },
  "limits.set": {
    roles: ["owner"],
    async run({ store, family, user, now }, input) {
      const message = "Enter an amount for each parent. Use 0 to approve everything yourself.";
      const limits = { amma: amount(input.amma, message), abba: amount(input.abba, message) };
      await store.set(family, "limits", limits);
      await store.audit(now, user.name, `Set spending limits: Amma ${taka(limits.amma)}, Abba ${taka(limits.abba)}`, family);
    },
  },

  /* ---------- Health record ---------- */
  "question.add": {
    roles: ["owner", "member"],
    async run({ store, family }, input) {
      await store.run(
        "INSERT INTO questions (family_id, elder, text) VALUES (?,?,?)",
        family,
        elderOf(input.elder),
        text(input.text, 300, "Write your question first."),
      );
    },
  },
  "document.add": {
    roles: ["owner", "member", "carer"],
    async run({ store, family, profile, user, now }, input) {
      const mime = oneOf(input.mimeType, ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"] as const);
      const data = typeof input.data === "string" ? Buffer.from(input.data, "base64") : Buffer.alloc(0);
      if (!data.length || data.length > 6 * 1024 * 1024) throw new Failure(400, "That file is too large. Use one under 6 MB.");
      const name = text(input.name, 120, "Choose a JPG, PNG, WebP or PDF file.");
      const elder = elderOf(input.elder);
      await store.run("INSERT INTO documents (family_id, elder, name, date, mime, body) VALUES (?,?,?,?,?,?)", family, elder, name, today(now), mime, data);
      await store.audit(now, user.name, `Added a document to ${profile.elders[elder].name}'s record`, family);
    },
  },
  "draft.create": {
    roles: ["owner", "member", "carer"],
    async run({ store, family, profile, user, now }, input) {
      const elder = elderOf(input.elder);
      const documentDate = /^\d{4}-\d{2}-\d{2}$/.test(text(input.date, 10)) ? text(input.date, 10) : "";
      const image = typeof input.image === "string" && input.image.startsWith("data:image/jpeg;base64,") && input.image.length < 700_000 ? input.image : "";
      const draft: Draft = {
        id: `d-${crypto.randomUUID().slice(0, 8)}`,
        elder,
        date: documentDate,
        doctor: text(input.doctor, 80),
        patientName: text(input.patientName, 80),
        medicines: rows(input.medicines)
          .map(draftMedicine)
          .filter((m) => m.name),
        instructions: rows(input.instructions)
          .map((i) => ({ text: text(i.text, 200), kind: oneOf(i.kind, KINDS), due: date(i.due, "Choose a date, today or later.") }))
          .filter((i) => i.text),
        warnings: rows(input.warnings, 10)
          .map((w) => text(w, 300))
          .filter(Boolean),
        image,
        handwritten: input.handwritten === true,
      };
      if (!draft.medicines.length && !draft.instructions.length) throw new Failure(400, "Nothing was kept to send.");
      await store.run("INSERT INTO drafts (family_id, id, elder, data) VALUES (?,?,?,?)", family, draft.id, elder, JSON.stringify(draft));
      await store.run(
        "INSERT INTO documents (family_id, elder, name, date) VALUES (?,?,?,?)",
        family,
        elder,
        `Prescription, ${draft.doctor || "doctor not read"}`,
        draft.date || today(now),
      );
      await store.audit(now, user.name, `Sent a prescription draft for ${profile.elders[elder].name} to the care lead`, family);
    },
  },
  "draft.discard": {
    roles: ["lead"],
    async run({ store, family, user, now }, input) {
      const removed = await store.run("DELETE FROM drafts WHERE family_id = ? AND id = ?", family, text(input.id, 40));
      if (removed.changes) await store.audit(now, user.name, "Discarded a prescription draft", family);
    },
  },
  /** FR-47: only here does anything read from a prescription become active, with a named person. */
  "draft.confirm": {
    roles: ["lead"],
    async run(context, input) {
      const { store, family, profile, user, now } = context;
      const row = await store.one<{ data: string }>("SELECT data FROM drafts WHERE family_id = ? AND id = ?", family, text(input.id, 40));
      if (!row) throw new Failure(404, "That draft has already been dealt with.");
      const draft = JSON.parse(row.data) as Draft;
      if (input.checked !== true) throw new Failure(400, "Tick that you have checked it against the paper.");
      const medicines = rows(input.medicines).map(draftMedicine);
      const instructions = rows(input.instructions).map((i) => ({
        text: text(i.text, 200),
        kind: oneOf(i.kind, KINDS),
        due: date(i.due, "Choose a date, today or later."),
      }));
      if (medicines.some((m) => !m.name || !m.dose || !m.timing) || instructions.some((i) => !i.text))
        throw new Failure(400, "Fill in the name, dose and timing of each medicine you keep, and a date for each instruction.");
      if (!medicines.length && !instructions.length) throw new Failure(400, "Nothing was kept to confirm.");
      if (input.allergyChecked !== true && medicines.some((m) => allergyWarning(m.name, profile.elders[draft.elder].allergies)))
        throw new Failure(409, "A medicine may clash with the recorded allergy. Confirm it with the doctor, or leave it out.");

      const source = draft.date ? `Prescription, ${dayMonth(draft.date)}` : "Prescription, date not read";
      const active = await store.all<{ n: number; name: string }>(
        "SELECT n, name FROM medicines WHERE family_id = ? AND elder = ? AND active",
        family,
        draft.elder,
      );
      for (const m of medicines) {
        // A newer line for the same drug replaces the old one. The old one is kept, marked stopped.
        for (const old of active.filter((a) => drugKey(a.name) === drugKey(m.name))) await store.run("UPDATE medicines SET active = false WHERE n = ?", old.n);
        const timing = capital([m.timing, /^continue$/i.test(m.duration) ? "" : m.duration].filter(Boolean).join(", for "));
        await store.run(
          "INSERT INTO medicines (family_id, elder, name, dose, timing, source, confirmed_by) VALUES (?,?,?,?,?,?,?)",
          family,
          draft.elder,
          m.name,
          m.dose,
          timing,
          source,
          user.name,
        );
      }

      for (const [i, line] of instructions.entries()) {
        const id = `rx-${draft.id}-${i}`;
        await store.saveItem(family, {
          id,
          elder: draft.elder,
          kind: line.kind,
          title: line.text.length > 60 ? `${line.text.slice(0, 57).trimEnd()}...` : line.text,
          detail: line.text,
          state: "proposed",
          due: line.due,
          owner: profile.people.manager.name,
          source: `${source}, confirmed by ${user.name}`,
          vendorCost: 0,
          fee: 0,
          feeNote: "",
          hours: 0,
          elderNote: "",
          awaitingQuote: true,
          history: [],
        });
        await store.addHistory(family, id, now, user.name, "Checked against the prescription and added.");
      }

      await store.run("DELETE FROM drafts WHERE family_id = ? AND id = ?", family, draft.id);
      // FR-35: a medicine change means the emergency facts are checked again.
      if (medicines.length) await store.set(family, "medicinesChanged", today(now));
      await store.audit(now, user.name, `Confirmed ${medicines.length} medicines and ${instructions.length} instructions from a prescription`, family);
      // TC-11: keep a record of what the person changed from what software read.
      for (const m of medicines) {
        const read = draft.medicines.find((r) => r.written === m.written);
        if (!read) continue;
        const was = `${read.name}, ${read.dose}, ${read.timing}`;
        const is = `${m.name}, ${m.dose}, ${m.timing}`;
        if (was !== is) await store.audit(now, user.name, `Corrected "${was}" to "${is}"`, family);
      }
    },
  },

  /* ---------- Morning call and emergency card ---------- */
  "checkin.save": {
    roles: ["owner", "member"],
    async run({ store, family, user, now }, input) {
      const deadline = text(input.deadline, 5);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(deadline)) throw new Failure(400, "Choose a deadline time.");
      const grace = Number(oneOf(String(input.grace), ["15", "30", "45", "60"] as const));
      const days = Array.isArray(input.activeDays) && input.activeDays.length === 7 ? input.activeDays.map(Boolean) : null;
      if (!days) throw new Failure(400, "The request could not be understood.");
      await store.set(family, "deadline", deadline);
      await store.set(family, "grace", grace);
      await store.set(family, "activeDays", days);
      await store.audit(now, user.name, "Changed the morning call times", family);
    },
  },
  "pause.add": {
    roles: ["owner", "member"],
    async run({ store, family, now }, input) {
      const from = date(input.from, "Choose both dates.");
      const to = date(input.to, "Choose both dates.");
      if (from < today(now)) throw new Failure(400, "A pause can't start in the past.");
      if (to < from) throw new Failure(400, "The end date is before the start date.");
      await store.run("INSERT INTO pauses (family_id, from_date, to_date, reason) VALUES (?,?,?,?)", family, from, to, text(input.reason, 120) || "Travel");
    },
  },
  "pause.remove": {
    roles: ["owner", "member"],
    async run({ store, family, now }, input) {
      await store.run("DELETE FROM pauses WHERE family_id = ? AND id = ? AND to_date >= ?", family, Number(input.id) || 0, today(now));
    },
  },
  "card.replace": {
    roles: ["owner"],
    async run({ store, family, profile, user, now }, input) {
      const elder = elderOf(input.elder);
      const versions = await store.setting<Record<ElderId, number>>(family, "cardVersion");
      await store.set(family, "cardVersion", { ...versions, [elder]: versions[elder] + 1 });
      await store.registerCard(family, elder, versions[elder] + 1);
      await store.run("DELETE FROM card_views WHERE family_id = ? AND elder = ?", family, elder);
      await store.audit(now, user.name, `Replaced ${profile.elders[elder].name}'s emergency card`, family);
    },
  },

  /* ---------- Plan, family and privacy ---------- */
  "plan.change": {
    roles: ["owner"],
    async run({ store, family, user, now }, input) {
      await requireNotCancelled(store, family);
      const next = PLANS.find((p) => p.id === input.plan);
      const plan = await store.setting<string>(family, "plan");
      const current = PLANS.find((p) => p.id === plan)!;
      if (!next || next.id === current.id) throw new Failure(400, "The request could not be understood.");
      // BR-03: upgrades apply at once, downgrades at renewal.
      if (next.price > current.price) {
        await store.set(family, "plan", next.id);
        await store.set(family, "nextPlan", null);
      } else await store.set(family, "nextPlan", next.id);
      await store.audit(now, user.name, `Chose the ${next.name} plan`, family);
    },
  },
  "plan.stay": {
    roles: ["owner"],
    async run({ store, family }) {
      await store.set(family, "nextPlan", null);
    },
  },
  "plan.cycle": {
    roles: ["owner"],
    async run({ store, family }, input) {
      await store.set(family, "cycle", oneOf(input.cycle, ["monthly", "quarterly", "yearly"] as const));
    },
  },
  "plan.pause": {
    roles: ["owner"],
    async run({ store, family, user, now }) {
      await requireNotCancelled(store, family);
      await store.set(family, "pausedFrom", renewal(now));
      await store.audit(now, user.name, "Paused the plan from the next renewal", family);
    },
  },
  "plan.cancel": {
    roles: ["owner"],
    async run({ store, family, user, now }) {
      await store.set(family, "cancelled", true);
      await store.set(family, "nextPlan", null);
      await store.set(family, "pausedFrom", null);
      await store.audit(now, user.name, "Cancelled the plan", family);
    },
  },
  "plan.resume": {
    roles: ["owner"],
    async run({ store, family, user, now }) {
      await store.set(family, "cancelled", false);
      await store.set(family, "pausedFrom", null);
      await store.audit(now, user.name, "Kept the plan running", family);
    },
  },
  "member.invite": {
    roles: ["owner"],
    async run({ store, family, user, now }, input) {
      const name = text(input.name, 80, "Enter your name.");
      await store.run("INSERT INTO invites (family_id, name, role) VALUES (?,?,?)", family, name, oneOf(input.role, ["Member", "Viewer"] as const));
      await store.audit(now, user.name, "Invited a family member", family);
    },
  },
  "complaint.add": {
    roles: ["owner", "member", "viewer"],
    async run({ store, family, user, now }, input) {
      const body = text(input.text, 1000, "Write what went wrong first.");
      const count = (await store.one<{ n: number }>("SELECT COUNT(*) AS n FROM complaints WHERE family_id = ?", family))!.n;
      const id = `C-0${14 + count}`;
      await store.run(
        "INSERT INTO complaints (family_id, id, text, raised, status, position) VALUES (?,?,?,?,?,?)",
        family,
        id,
        body,
        today(now),
        `Received. We resolve or explain by ${dayMonth(addDays(today(now), 5))}.`,
        await store.first(family, "complaints"),
      );
      await store.audit(now, user.name, `Raised complaint ${id}`, family);
    },
  },
  "channels.set": {
    roles: ["owner", "member"],
    async run({ store, family }, input) {
      const channels = { whatsapp: input.whatsapp === true, sms: input.sms === true, email: input.email === true };
      if (!Object.values(channels).some(Boolean)) throw new Failure(409, "Keep at least one way to reach you, so urgent alerts can get through.");
      await store.set(family, "channels", channels);
    },
  },
  /*
    The owner keeps the family's details current: phone numbers, how each parent is, who else to
    call. Conditions and allergies are health records: the care lead confirms those (FR-44).
  */
  /** A new code for the parents' screen. Phones signed in with the old code are signed out. */
  "parentCode.renew": {
    roles: ["owner"],
    async run({ store, family, user, now }) {
      await renewParentCode(store, family);
      await store.audit(now, user.name, "Made a new code for the parents' screen; phones using the old one were signed out", family);
    },
  },
  "profile.update": {
    roles: ["owner"],
    async run({ store, family, user, now }, input) {
      const row = await store.one<{ profile: string }>("SELECT profile FROM families WHERE id = ?", family);
      if (!row) throw new Failure(404, "Not found.");
      const before = JSON.parse(row.profile) as FamilyProfile;
      const next = structuredClone(before);
      // Numbers are checked only when they change: the sample ones are placeholders.
      const phone = (value: unknown, was: string | undefined, label: string) => {
        const p = text(value, 30);
        if (p === (was ?? "") || !p) return p;
        if (!/^\+?[\d\s()-]{7,20}$/.test(p)) throw new Failure(400, `Check ${label}: use digits, spaces and a + only.`);
        return p;
      };
      const elders = (input.elders && typeof input.elders === "object" ? input.elders : {}) as Record<string, Input>;
      for (const id of ["amma", "abba"] as const) {
        const e = elders[id];
        if (!e) continue;
        const elder = next.elders[id];
        const who = id === "amma" ? "the mother's phone" : "the father's phone";
        elder.phone = phone(e.phone, elder.phone, who);
        elder.mobility = e.mobility ? oneOf(e.mobility, MOBILITY) : elder.mobility;
        elder.memory = e.memory ? oneOf(e.memory, MEMORY) : elder.memory;
        if (Array.isArray(e.assistance)) elder.assistance = e.assistance.filter((a): a is string => (ASSISTANCE as readonly string[]).includes(a as string));
        if (typeof e.instructions === "string")
          elder.instructions = e.instructions
            .split("\n")
            .map((l) => l.trim().slice(0, 200))
            .filter(Boolean)
            .slice(0, 12);
      }
      const person = (value: unknown, was: { name: string; phone: string; where: string }, label: string) => {
        const p = (value && typeof value === "object" ? value : {}) as Input;
        const name = text(p.name, 80);
        const number = phone(p.phone, was.phone, label);
        if (name && !number) throw new Failure(400, `Add a phone number for ${name}.`);
        return { ...was, name, phone: number, where: text(p.where, 80) };
      };
      if (input.son) next.people.son = person(input.son, next.people.son, "the family contact's phone");
      if (input.neighbour) {
        const was = next.people.neighbour;
        const neighbour = person(input.neighbour, was, "the neighbour's phone");
        // FR-29: someone new has not agreed yet; the date is kept while it is the same person.
        const agreed = (input.neighbour as Input).agreed === true && neighbour.name !== "";
        next.people.neighbour = { ...neighbour, agreed: agreed ? (was.agreed && was.name === neighbour.name ? was.agreed : today(now)) : "" };
      }
      if (input.ownerPhone !== undefined) next.people.daughter.phone = phone(input.ownerPhone, next.people.daughter.phone, "your phone");
      if (input.landmark !== undefined) next.landmark = text(input.landmark, 120);

      const changed: string[] = [];
      for (const id of ["amma", "abba"] as const)
        if (JSON.stringify(next.elders[id]) !== JSON.stringify(before.elders[id])) changed.push(`${before.elders[id].call}'s details`);
      if (JSON.stringify(next.people) !== JSON.stringify(before.people)) changed.push("contacts");
      if (next.landmark !== before.landmark) changed.push("landmark");
      if (!changed.length) return;
      await store.run("UPDATE families SET profile = ? WHERE id = ?", JSON.stringify(next), family);
      await store.audit(now, user.name, `Updated the family profile: ${changed.join(", ")}`, family);
    },
  },
  "request.note": {
    roles: ["owner", "member"],
    async run({ store, family, user, now }, input) {
      const what = oneOf(input.what, ["carer", "deletion"] as const);
      await store.audit(now, user.name, what === "carer" ? "Asked for a different care manager" : "Asked for the family's data to be deleted", family);
    },
  },

  /* ---------- Desk ---------- */
  "desk.record": {
    roles: ["desk"],
    async run({ store, family, user, now }, input) {
      const caseId = text(input.caseId, 60, "The request could not be understood.");
      if (await store.one("SELECT 1 FROM desk_closed WHERE family_id = ? AND case_id = ?", family, caseId))
        throw new Failure(409, "That case is already closed.");
      const what = text(input.text, 300, "Write what happened first.");
      await store.run("INSERT INTO desk_steps (family_id, case_id, text) VALUES (?,?,?)", family, caseId, what);
      await store.audit(now, user.name, `Desk case ${caseId}: ${what}`, family);
    },
  },
  "desk.close": {
    roles: ["desk"],
    async run({ store, family, user, now }, input) {
      const caseId = text(input.caseId, 60, "The request could not be understood.");
      const outcome = text(input.outcome, 200, "Choose what happened");
      if (await store.one("SELECT 1 FROM desk_closed WHERE family_id = ? AND case_id = ?", family, caseId))
        throw new Failure(409, "That case is already closed.");
      await store.run("INSERT INTO desk_closed (family_id, case_id, outcome) VALUES (?,?,?)", family, caseId, outcome);
      await store.audit(now, user.name, `Closed desk case ${caseId}: ${outcome}`, family);
    },
  },
};

/** Changes the morning-call situation. Only offered in demo mode. */
export async function setDemoCheck(store: Store, family: string, value: unknown) {
  await store.set(family, "check", oneOf(value, CHECKS));
  await store.run("DELETE FROM desk_steps WHERE family_id = ?", family);
  await store.run("DELETE FROM desk_closed WHERE family_id = ?", family);
}

/** A stored file, only from the family the person has open. */
export async function documentFile(store: Store, family: string, id: number) {
  const row = await store.one<{ body: Buffer | Uint8Array | null; mime: string | null }>(
    "SELECT body, mime FROM documents WHERE family_id = ? AND id = ?",
    family,
    id,
  );
  if (!row?.body || !row.mime) throw new Failure(404, "There is no file for this document.");
  return { body: Buffer.from(row.body), mime: row.mime };
}

/* ---------- Office: families and the companions who serve them ---------- */

const parentOf = (v: unknown, id: ElderId, fallback: string) => {
  const p = (v && typeof v === "object" ? v : {}) as Input;
  const name = text(p.name, 80, "Enter each parent's full name.");
  const age = Math.round(Number(p.age));
  if (!(age >= 40 && age <= 120)) throw new Failure(400, "Enter each parent's age.");
  return {
    id,
    call: text(p.call, 30) || fallback,
    name,
    banglaName: text(p.banglaName, 80),
    age,
    techLevel: 2 as const,
    conditions: [],
    allergies: [],
    medicines: [],
    instructions: [],
    nextCompanionCall: "",
  };
};

/** A new family's profile. Service contacts (desk, care lead, caller) are copied from an existing family. */
async function newProfile(store: Store, input: Input): Promise<FamilyProfile> {
  const owner = (input.owner && typeof input.owner === "object" ? input.owner : {}) as Input;
  const ownerName = text(owner.name, 80, "Enter the owner's name.");
  const first = await store.one<{ id: string }>("SELECT id FROM families ORDER BY n LIMIT 1");
  const service = first ? (await store.profile(first.id)).people : null;
  const blank = { name: "", phone: "" };
  const staff = (role: string) => ({ name: "", role, since: "", checks: "", phone: service?.desk.phone ?? "" });
  return {
    family: {
      name: text(input.name, 80, "Enter the family name."),
      owner: ownerName,
      city: text(input.city, 60),
      home: text(input.home, 160, "Enter the parents' home address."),
    },
    people: {
      manager: staff("Care manager"),
      backup: staff("Backup care manager"),
      caller: service?.caller ?? staff("Companion caller"),
      lead: service?.lead ?? staff("Care lead (nurse)"),
      desk: service?.desk ?? { name: "Shongeachi desk", phone: "" },
      neighbour: { ...blank, where: "" },
      daughter: { name: ownerName, where: text(owner.where, 60) || "Family owner", phone: text(owner.phone, 30) },
      son: { ...blank, where: "" },
    },
    elders: { amma: parentOf(input.amma, "amma", "Amma"), abba: parentOf(input.abba, "abba", "Abba") },
    emergency: { hospital: "", hospitalRoute: "", ambulance: "", keyHolder: "", decision: ownerName, payer: ownerName, confirmed: "", reviewBy: "" },
    visits: [],
    checkExceptions: {},
    checkTimes: [],
  };
}

async function carerOf(store: Store, id: unknown) {
  const carer = await store.one<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = ? AND role = 'carer' AND NOT disabled", text(id, 60));
  if (!carer) throw new Failure(404, "We can't find that care manager.");
  return carer;
}
async function familyOf(store: Store, id: unknown) {
  const family = await store.one<{ id: string; name: string }>("SELECT id, name FROM families WHERE id = ?", text(id, 60));
  if (!family) throw new Failure(404, "We can't find that family.");
  return family;
}

export const OFFICE_ACTIONS: Record<string, OfficeAction> = {
  /** FR-35: the emergency facts were checked with the family; the next check is in 90 days. */
  "emergency.confirm": {
    roles: ["lead", "admin"],
    async run({ store, user, now }, input) {
      const family = await familyOf(store, input.family);
      const row = (await store.one<{ profile: string }>("SELECT profile FROM families WHERE id = ?", family.id))!;
      const profile = JSON.parse(row.profile) as FamilyProfile;
      const review = new Date(Date.parse(`${today(now)}T00:00:00Z`) + 90 * 86_400_000).toISOString().slice(0, 10);
      profile.emergency = { ...profile.emergency, confirmed: today(now), reviewBy: review };
      await store.run("UPDATE families SET profile = ? WHERE id = ?", JSON.stringify(profile), family.id);
      await store.audit(now, user.name, `Confirmed the emergency facts of the ${family.name}; next check by ${review}`, family.id);
    },
  },
  /** A new family, with its owner's account. An existing family account is linked instead. */
  "family.create": {
    roles: ["admin"],
    async run({ store, user, now }, input) {
      const profile = await newProfile(store, input);
      const owner = input.owner as Input;
      const contact = text(owner.contact, 120, "Enter the owner's email address.").toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) throw new Failure(400, "Enter an email address like name@example.com.");
      const existing = await store.one<{ id: string; role: Role }>("SELECT id, role FROM users WHERE contact = ?", contact);
      if (existing && existing.role !== "owner") throw new Failure(409, "That email belongs to an account that is not a family owner.");
      const slug =
        profile.family.name
          .toLowerCase()
          .replace(/ family$/, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 30) || "family";
      const id = (await store.one("SELECT 1 FROM families WHERE id = ?", slug)) ? `${slug}-${crypto.randomUUID().slice(0, 4)}` : slug;
      await store.createFamily(id, profile);
      const ownerId = existing?.id ?? `u-${crypto.randomUUID().slice(0, 8)}`;
      if (!existing)
        await store.run(
          "INSERT INTO users (id, name, contact, role, title) VALUES (?,?,?,'owner',?)",
          ownerId,
          profile.family.owner,
          contact,
          `${profile.family.name}, owner`,
        );
      await store.run("INSERT INTO family_members (family_id, user_id) VALUES (?,?)", id, ownerId);
      await store.audit(now, user.name, `Added the ${profile.family.name}`, id);
    },
  },
  /** Links a care manager to a family, as main or backup. One person can serve many families. */
  "carer.assign": {
    roles: ["admin"],
    async run({ store, user, now }, input) {
      const family = await familyOf(store, input.family);
      const carer = await carerOf(store, input.user);
      const main = input.main === true;
      // A main care manager looks after at most 10 parents, and specialised ones where a booking asked.
      if (main) {
        const booked = await store.one<{ specialised: boolean }>("SELECT specialised FROM bookings WHERE family_id = ?", family.id);
        await checkCapacity(store, carer.id, { family: family.id, specialised: booked?.specialised });
      }
      await store.assignCarer(family.id, carer.id, main, today(now));
      await store.audit(now, user.name, `Made ${carer.name} ${main ? "the care manager" : "a backup care manager"} for the ${family.name}`, family.id);
    },
  },
  "carer.unassign": {
    roles: ["admin"],
    async run({ store, user, now }, input) {
      const family = await familyOf(store, input.family);
      const carer = await carerOf(store, input.user);
      const removed = await store.run("DELETE FROM carer_assignments WHERE family_id = ? AND user_id = ?", family.id, carer.id);
      if (removed.changes) await store.audit(now, user.name, `Took ${carer.name} off the ${family.name}`, family.id);
    },
  },
};
