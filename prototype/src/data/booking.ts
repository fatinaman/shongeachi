/*
  Booking care: what a son or daughter tells us about their parents before the office plans the
  service. Shared by the public booking form and the server, which checks it.
*/
import { DISCOUNT, PLANS, SECOND_PARENT } from "./plans.ts";
import type { Cycle, ElderId, PlanId } from "./types.ts";

export const CONDITIONS = [
  "Diabetes",
  "High blood pressure",
  "Heart disease",
  "Arthritis or joint pain",
  "Asthma or COPD",
  "Kidney disease",
  "Past stroke",
  "Parkinson's",
  "Hearing loss",
  "Poor eyesight",
  "Low mood or loneliness",
] as const;

export const MOBILITY = ["Walks without help", "Walks with a stick or a hand", "Uses a wheelchair", "Mostly in bed"] as const;
export const MEMORY = ["No problems", "Some forgetting", "Mild dementia (diagnosed)", "Advanced dementia"] as const;

export const ASSISTANCE = [
  "Company and regular check-ins",
  "Medicines and refills",
  "Doctor visits and hospital",
  "Shopping and errands",
  "Bills and paperwork",
  "Help at home: bathing, dressing, moving",
  "Physiotherapy at home (licensed partner)",
] as const;

/** What the elder can do with a phone, mapped to the technology levels of SRS 2.5. */
export const PHONE_USE = [
  { level: 1, label: "Doesn't use a phone" },
  { level: 2, label: "Can give a missed call" },
  { level: 3, label: "Answers calls and presses keys" },
  { level: 4, label: "Uses a smartphone with help" },
  { level: 5, label: "Uses a smartphone on their own" },
] as const;

export const VISIT_LENGTHS = [
  { id: "standard", label: "A usual visit, about 2 hours", hint: "Included in every plan." },
  { id: "half", label: "Extended: half a day, up to 4 hours", hint: "US$35 each, or from your plan's flexible hours." },
  { id: "full", label: "Several hours: a full day, up to 8 hours", hint: "US$59 each. For hospital days or a parent who needs company for longer." },
] as const;
export type VisitLength = (typeof VISIT_LENGTHS)[number]["id"];

export const TIMES_OF_DAY = ["Morning, 9 am to 12 pm", "Afternoon, 12 to 4 pm", "Evening, 4 to 7 pm"] as const;
export const COMPANION_GENDER = ["No preference", "Woman", "Man"] as const;
export const RELATIONS = ["Daughter", "Son", "Daughter-in-law", "Son-in-law", "Other relative"] as const;

export interface ParentDetails {
  name: string;
  /** What the family calls them: Amma, Abba, Ma, Baba. */
  call: string;
  age: number;
  phone: string;
  conditions: string[];
  otherConditions: string;
  allergies: string;
  mobility: string;
  memory: string;
  assistance: string[];
  careNeeds: string;
  techLevel: number;
}

export interface BookingData {
  plan: PlanId;
  cycle: Cycle;
  owner: { name: string; email: string; phone: string; city: string; relation: string };
  home: string;
  area: string;
  landmark: string;
  amma: ParentDetails;
  abba: ParentDetails;
  visitLength: VisitLength;
  /** Extra hours a month the family expects to need, beyond the plan. */
  extraHours: number;
  /** YYYY-MM-DD */
  firstVisit: string;
  timeOfDay: string;
  companionGender: string;
  /** The family asks for a companion trained for specialised care. */
  specialised: boolean;
  /** For a parent with mild dementia: who decides for them (SRS BR-12). */
  decisionMaker: string;
  notes: string;
}

export type BookingStatus = "requested" | "confirmed" | "declined";

export interface Booking {
  id: string;
  /** Shown to the family, "BK-2001". */
  ref: string;
  status: BookingStatus;
  createdAt: string;
  data: BookingData;
  /** Worked out from the parents' needs, or asked for. */
  specialised: boolean;
  familyId: string | null;
  decidedAt: string;
  decidedBy: string;
  /** The first visit the office confirmed, "2026-12-08T10:00". */
  visit: string;
  carer: string;
  note: string;
}

const NEED_SPECIALIST_CONDITIONS = ["Past stroke", "Parkinson's"];
const NEED_SPECIALIST_MOBILITY = ["Uses a wheelchair", "Mostly in bed"];

/** Why a parent needs a specialised companion, in words, or "" if they don't. */
export function specialistReason(p: Pick<ParentDetails, "conditions" | "mobility" | "memory">) {
  if (p.memory.startsWith("Mild dementia")) return "Mild dementia";
  if (NEED_SPECIALIST_MOBILITY.includes(p.mobility)) return p.mobility;
  return p.conditions.find((c) => NEED_SPECIALIST_CONDITIONS.includes(c)) ?? "";
}
export const needsSpecialist = (d: Pick<BookingData, "specialised" | "amma" | "abba">) =>
  d.specialised || (["amma", "abba"] as ElderId[]).some((e) => specialistReason(d[e]) !== "");

/** The monthly plan fee for two parents, after the discount for paying ahead, in US$. */
export function monthlyFee(plan: PlanId, cycle: Cycle) {
  const base = PLANS.find((p) => p.id === plan)?.price ?? 0;
  return Math.round(base * (1 + SECOND_PARENT) * (1 - DISCOUNT[cycle]) * 100) / 100;
}
export const JOINING_FEE = 49;
