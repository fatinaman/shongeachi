import type { PlanId } from "./types.ts";

/** Test prices from the plan document (section 3) and SRS section 9. Configuration, not code (NFR-28). */
export interface Plan {
  id: PlanId;
  name: string;
  bangla: string;
  meaning: string;
  price: number;
  forWhom: string;
  visits: number;
  hours: number;
  calls: string;
  update: string;
  medicine: string;
  safety: string;
  nurse: string;
}

export const PLANS: Plan[] = [
  {
    id: "khobor",
    name: "Khobor",
    bangla: "খবর",
    meaning: "news",
    price: 59,
    forWhom: "An independent, healthy parent",
    visits: 2,
    hours: 0,
    calls: "1 a week",
    update: "After each visit",
    medicine: "Stock check at visits",
    safety: "At joining",
    nurse: "Extra",
  },
  {
    id: "pashe",
    name: "Pashe",
    bangla: "পাশে",
    meaning: "beside you",
    price: 119,
    forWhom: "Regular help needed",
    visits: 4,
    hours: 3,
    calls: "1 a week",
    update: "After each visit, plus a weekly voice note",
    medicine: "Refill coordination",
    safety: "Every 3 months",
    nurse: "Extra",
  },
  {
    id: "ashroy",
    name: "Ashroy",
    bangla: "আশ্রয়",
    meaning: "shelter",
    price: 219,
    forWhom: "Frequent hospital or home needs",
    visits: 4,
    hours: 10,
    calls: "2 a week",
    update: "As Pashe, plus a monthly family call",
    medicine: "Refills and pill box set-up",
    safety: "Monthly",
    nurse: "1 a month",
  },
];

export const PLAN_ROWS: { label: string; get: (p: Plan) => string }[] = [
  { label: "Home visits a month", get: (p) => String(p.visits) },
  { label: "Hours for errands and hospital", get: (p) => (p.hours ? `${p.hours} a month` : "Buy as needed") },
  { label: "Companion calls", get: (p) => p.calls },
  { label: "What you receive", get: (p) => p.update },
  { label: "Medicine", get: (p) => p.medicine },
  { label: "Home safety check", get: (p) => p.safety },
  { label: "Nurse visit (licensed partner)", get: (p) => p.nurse },
  { label: "Urgent help line", get: (p) => (p.id === "ashroy" ? "Included, first in queue" : "Included") },
];

export const EXTRAS: { item: string; price: string; includes: string }[] = [
  { item: "Joining assessment", price: "US$49", includes: "Interview, consent, home safety check, medical file, emergency sheet" },
  { item: "Hospital day", price: "US$59", includes: "Up to 8 hours on site, plus travel" },
  { item: "Hospital half day", price: "US$35", includes: "Up to 4 hours" },
  { item: "Extra hour", price: "US$8", includes: "Errands, paperwork, supervision. We ask you first" },
  { item: "Second parent in the same home", price: "+35% of plan", includes: "Their own file, calls and checks" },
  { item: "Celebration visit", price: "US$20 plus gift", includes: "Eid, birthday, recorded greeting" },
];

export const SECOND_PARENT = 0.35;
export const DISCOUNT = { monthly: 0, quarterly: 0.03, yearly: 0.05 } as const;
/** Planning rate from the plan document, used only for "about US$" hints. */
export const BDT_PER_USD = 125;
export const URGENT_ADVANCE_LIMIT = 5000;
export const PAUSE_FEE = 15;
