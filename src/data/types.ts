import type { Booking } from "./booking.ts";
import type { Application, CompanionLevel, CompanionProfile } from "./companions.ts";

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
  /** From the booking form, for families who booked on the site. */
  phone?: string;
  mobility?: string;
  memory?: string;
  assistance?: string[];
}

export type ItemState = "proposed" | "approved" | "paid" | "arranged" | "done" | "verified" | "overdue" | "refused" | "cancelled";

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
  /** The medicines were written by hand: software misreads handwriting more often. */
  handwritten?: boolean;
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
  /** A recorded voice note, opened at /api/media/<id>. */
  audio?: string;
}

/** A visit record waiting for the care lead before the family sees it (FR-54). */
export interface ReportToCheck {
  id: string;
  familyId: string;
  family: string;
  carer: string;
  savedAt: string;
  minutes: number;
  serious: boolean;
  checklist: ChecklistRow[];
  audio?: string;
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
  /** The receipt photo, if one was kept. */
  photo?: string;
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
  send?: { action: string; input: object; family?: string };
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

/** A companion's latest shared position, for the office's map. */
export interface CompanionPosition {
  userId: string;
  name: string;
  lat: number;
  lng: number;
  /** Metres. */
  accuracy: number;
  /** Dhaka time, "2026-12-04T09:18". */
  at: string;
}

export type MediaKind = "voice" | "receipt";

/** A voice note from a visit or a photo of a receipt, without the file. GET /api/media/<id> has it. */
export interface MediaItem {
  id: string;
  familyId: string;
  family: string;
  kind: MediaKind;
  /** The visit record or ledger line it belongs to. */
  ref: string;
  elder: string;
  about: string;
  mime: string;
  size: number;
  by: string;
  at: string;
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

export interface Contact {
  name: string;
  role?: string;
  since?: string;
  checks?: string;
  where?: string;
  phone: string;
}

/** A care manager as the family sees them. Level, joined and skills are filled for companions. */
export type Staff = Contact & { role: string; since: string; checks: string; level?: CompanionLevel; joined?: string; skills?: string[] };

/** A companion asks the office to change their phone number. */
export interface StaffRequest {
  id: string;
  userId: string;
  name: string;
  kind: "phone";
  phone: string;
  /** The number before. */
  was: string;
  reason: string;
  status: "open" | "approved" | "declined";
  at: string;
  decidedAt: string;
  decidedBy: string;
  /** Why it was declined. */
  note: string;
}

/**
  Everything about one family that is not a record: who they are, who to call, both parents, the
  emergency plan, visits and the morning-call history. Stored with the family on the server.
*/
export interface FamilyProfile {
  family: { name: string; owner: string; city: string; home: string };
  people: {
    manager: Staff;
    backup: Staff;
    caller: Staff;
    lead: Staff;
    desk: Contact;
    /** FR-29: called after a missed morning call only if they agreed; `agreed` is the day they did, or "". */
    neighbour: Contact & { where: string; agreed?: string };
    daughter: Contact & { where: string };
    son: Contact & { where: string };
  };
  elders: Record<ElderId, Elder>;
  emergency: {
    hospital: string;
    hospitalRoute: string;
    ambulance: string;
    keyHolder: string;
    decision: string;
    payer: string;
    confirmed: string;
    reviewBy: string;
  };
  visits: Visit[];
  checkExceptions: Record<string, { state: "missed" | "skipped" | "unknown"; note: string }>;
  checkTimes: string[];
  /** A landmark near the home, to find it. */
  landmark?: string;
  /** What the family asked for when they booked. */
  service?: { visitLength: string; extraHours: number; timeOfDay: string; companionGender: string; notes: string };
}

/** A family this person can open. Companions see whether they are its main or backup companion. */
export interface FamilyChoice {
  id: string;
  name: string;
  area: string;
  companion?: "main" | "backup";
  /** The next visit on the family's plan, "2026-12-04T14:00". */
  nextVisit?: string;
}

/** For the office: every family with its companions. */
export interface FamilyAdmin {
  id: string;
  name: string;
  city: string;
  plan: string;
  members: { id: string; name: string; contact: string; role: string }[];
  companions: { id: string; name: string; main: boolean; since: string }[];
  /** The parents, home, contacts and emergency plan, for the office. */
  profile: FamilyProfile;
  cycle: Cycle;
  /** Visits recorded by care managers, and the last one. */
  visits: number;
  lastVisit: string;
  /** The day a medicine last changed, or "". The emergency facts are checked again after it (FR-35). */
  medicinesChanged: string;
}

/** For the office: a companion with their record and the families they serve. */
export interface CarerAdmin {
  id: string;
  name: string;
  contact: string;
  username: string;
  profile: CompanionProfile;
  families: { id: string; name: string; main: boolean }[];
  /** Parents they serve as main companion (two for each family). */
  elders: number;
}

/** The parents' own screen: who to call, most urgent first (server/parents.ts). */
export interface ParentScreen {
  family: string;
  elders: { name: string; banglaName: string }[];
  calls: { id: string; en: string; bn: string; name?: string; number: string; urgent?: boolean }[];
  nextVisit?: { date: string; time: string; carer: string };
}

/** A companion: one family they serve, with its open care items and spending limits. */
export interface FamilyWork {
  familyId: string;
  family: string;
  area: string;
  /** The parents' names. */
  elders: Record<ElderId, string>;
  limits: Record<ElderId, number>;
  items: CareItem[];
}

/** What the server sends. Sections a role may not see arrive empty (SRS appendix A). */
export interface ServerState {
  /** The signed-in person's own account, or null when signed out. */
  account: { contact: string; username: string; hasPassword: boolean } | null;
  /** The family shown now, or null when the person has none (or is signed out). */
  familyId: string | null;
  families: FamilyChoice[];
  profile: FamilyProfile | null;
  /** Office only: every family, and the care manager accounts that can be linked. */
  allFamilies: FamilyAdmin[];
  /** The open family's voice notes and receipt photos this person may see. */
  media: MediaItem[];
  /** Office only: every family's voice notes and receipt photos. */
  allMedia: MediaItem[];
  /** Office only: where companions on duty are. */
  positions: CompanionPosition[];
  /** A companion: when they last shared their position, or "" when they aren't sharing. */
  sharingSince: string;
  /** Office only: every family's spending, with receipts. */
  allLedger: (LedgerLine & { familyId: string; family: string })[];
  /** The open family's accounts, for its own members. */
  members: { name: string; role: string }[];
  carers: CarerAdmin[];
  /** A companion: their own record. */
  me: CarerAdmin | null;
  /** Approved visit reports of the open family, for its own people. */
  reports: Visit[];
  /** Care lead: visit records waiting to be approved for the family. */
  reportsToCheck: ReportToCheck[];
  /** A companion: every family they serve, with its open care items. */
  work: FamilyWork[];
  /** The code the parents type to open their screen. Owner and members only. */
  parentCode: string;
  /** Phone number requests: the office sees all, a companion their own. */
  requests: StaffRequest[];
  /** Office only: people applying to be companions. */
  applications: Application[];
  /** Bookings: the office sees all, a family account its own. */
  bookings: Booking[];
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
