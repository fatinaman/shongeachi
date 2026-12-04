export type ElderId = "amma" | "abba";

export interface Medicine {
  name: string;
  dose: string;
  timing: string;
  source: string;
  confirmedBy: string;
}

export interface Elder {
  id: ElderId;
  /** What the family calls them. */
  call: string;
  name: string;
  banglaName: string;
  age: number;
  /** 1 to 5, what the elder is willing and able to do (SRS 2.5). */
  techLevel: 1 | 2 | 3 | 4 | 5;
  conditions: string[];
  allergies: string[];
  medicines: Medicine[];
  instructions: string[];
  nextCompanionCall: string;
}

export type ItemState =
  | "proposed"
  | "approved"
  | "paid"
  | "arranged"
  | "done"
  | "verified"
  | "overdue"
  | "refused"
  | "cancelled";

export type ItemKind = "medicine" | "test" | "appointment" | "home" | "repair" | "errand";

export interface HistoryEntry {
  at: string;
  who: string;
  what: string;
}

export interface Receipt {
  vendor: string;
  number: string;
  /** YYYY-MM-DD, or empty when the date could not be read. */
  at: string;
  lines: { label: string; amount: number }[];
  /** The model that transcribed the photo. Absent on the sample receipts. */
  readBy?: string;
}

export interface DraftMedicine {
  name: string;
  dose: string;
  timing: string;
  duration: string;
  /** The dosing line as it appears on the paper. */
  written: string;
  unclear: boolean;
}

export interface DraftInstruction {
  text: string;
  kind: ItemKind;
  due: string;
}

/** What software read from a prescription. Nothing in it is active until a person confirms it (FR-47). */
export interface Draft {
  id: string;
  elder: ElderId;
  date: string;
  doctor: string;
  patientName: string;
  medicines: DraftMedicine[];
  instructions: DraftInstruction[];
  warnings: string[];
  /** A small copy of the uploaded photo to check against, as a data URL. Empty for PDFs and the sample. */
  image: string;
}

export interface CareItem {
  id: string;
  elder: ElderId;
  kind: ItemKind;
  title: string;
  detail: string;
  state: ItemState;
  due: string;
  owner: string;
  source: string;
  /** Vendor cost and our fee are always separate (BR-10). Amounts in whole taka. */
  vendorCost: number;
  fee: number;
  feeNote: string;
  hours: number;
  elderNote: string;
  repeats?: string;
  awaitingQuote?: boolean;
  /** Who said no, when state is "refused". The elder's refusal is always shown (FR-18). */
  refusedBy?: string;
  receipt?: Receipt;
  proof?: string;
  history: HistoryEntry[];
}

export type Rating = "fine" | "watch" | "concern" | "private";

export interface ChecklistRow {
  area: string;
  rating: Rating;
  note: string;
}

export interface Visit {
  id: string;
  date: string;
  time: string;
  carer: string;
  status: "scheduled" | "done" | "missed";
  minutes?: number;
  sentAt?: string;
  summary?: string;
  checklist?: ChecklistRow[];
  words?: { who: string; text: string };
  voice?: { from: string; seconds: number; text: string; bangla: string };
  photo?: string;
  linked?: string[];
  note?: string;
}

export type CheckState = "received" | "waiting" | "missed" | "unknown";

export interface LedgerLine {
  id: string;
  date: string;
  what: string;
  elder: ElderId;
  vendorCost: number;
  fee: number;
  approvedBy: string;
  receipt?: Receipt;
  noReceipt?: string;
}

export type PlanId = "khobor" | "pashe" | "ashroy";
export type Cycle = "monthly" | "quarterly" | "yearly";

export interface Complaint {
  id: string;
  text: string;
  raised: string;
  status: string;
}

export interface QueuedRecord {
  id: string;
  label: string;
  savedAt: string;
  sent: boolean;
  /** A visit record that raised a serious concern. It reaches the desk once sent. */
  serious?: boolean;
  /** An expense rather than a visit record. */
  expense?: boolean;
  /** What to ask the server to do. Cleared once it has been received. */
  send?: { action: string; input: object };
}

export interface CardView {
  at: string;
  where: string;
}

export interface Pause {
  id: number;
  from: string;
  to: string;
  reason: string;
}

export interface FiledDocument {
  id: number;
  elder: ElderId;
  name: string;
  date: string;
  /** True when the server holds the file itself. */
  hasFile: boolean;
}

export interface VisitRecord {
  id: string;
  savedAt: string;
  minutes: number;
  serious: boolean;
}

export interface Lead {
  at: string;
  name: string;
  email: string;
  city: string;
  who: string;
  area: string;
  plan: string;
  notes: string;
}

export interface LogEntry {
  at: string;
  who: string;
  what: string;
}

/** What the server sends. Sections a role may not see arrive empty (SRS appendix A). */
export interface ServerState {
  check: CheckState;
  items: CareItem[];
  ledger: LedgerLine[];
  /** FR-37: one spending limit for each parent. */
  limits: Record<ElderId, number>;
  questions: Record<ElderId, string[]>;
  /** Read from a prescription, waiting for the nurse. */
  drafts: Draft[];
  /** The active list: only medicines a named person has confirmed. */
  medicines: Record<ElderId, Medicine[]>;
  documents: FiledDocument[];
  cardVersion: Record<ElderId, number>;
  cardTokens: Record<ElderId, string>;
  cardViews: Record<ElderId, CardView[]>;
  deadline: string;
  grace: number;
  activeDays: boolean[];
  pauses: Pause[];
  plan: PlanId;
  nextPlan: PlanId | null;
  cycle: Cycle;
  pausedFrom: string | null;
  cancelled: boolean;
  complaints: Complaint[];
  channels: { whatsapp: boolean; sms: boolean; email: boolean };
  invited: { name: string; role: string }[];
  records: VisitRecord[];
  deskResults: Record<string, string[]>;
  deskClosed: Record<string, string>;
  audit: LogEntry[];
  leads: Lead[];
}
