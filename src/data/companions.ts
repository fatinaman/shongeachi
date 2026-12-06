/*
  Companions (care managers): their experience tags, how many parents each may serve, and what an
  application collects. Shared by the server (which enforces it) and the screens (which explain it).
*/

export type CompanionLevel = "novice" | "experienced" | "senior";

export const LEVELS: { id: CompanionLevel; label: string; meaning: string }[] = [
  { id: "novice", label: "Novice", meaning: "New to care work, or less than a year of it. Works with a senior companion as backup." },
  { id: "experienced", label: "Experienced", meaning: "One to five years of care work. Serves families on their own." },
  { id: "senior", label: "Senior Companion", meaning: "Five years or more. Takes families with specialised needs and guides newer companions." },
];
export const levelLabel = (level: CompanionLevel | undefined) => LEVELS.find((l) => l.id === level)?.label ?? "Novice";
/** What the office starts with when approving an applicant, from their years of care work before joining. */
export const suggestLevel = (priorYears: number): CompanionLevel => (priorYears >= 5 ? "senior" : priorYears >= 1 ? "experienced" : "novice");

/** Parents served as main companion: about 5 or 6 is right, never more than 10. */
export const IDEAL_ELDERS = 6;
export const MAX_ELDERS = 10;
/** Each family is two parents. */
export const ELDERS_PER_FAMILY = 2;

/** Whole years from `joined` to `today` (both YYYY-MM-DD). */
export function yearsBetween(joined: string, today: string) {
  if (!joined) return 0;
  const [y1, m1, d1] = joined.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  return Math.max(0, y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0));
}
/** "3 years with Shongeachi", "Less than a year with Shongeachi". */
export function tenure(joined: string, today: string) {
  const years = yearsBetween(joined, today);
  return years === 0 ? "Less than a year with Shongeachi" : years === 1 ? "1 year with Shongeachi" : `${years} years with Shongeachi`;
}

export const SKILLS = [
  "First aid",
  "Caregiver or nursing training",
  "Dementia care",
  "Stroke or bedridden care",
  "Diabetes and blood pressure checks",
  "Helping someone walk or move safely",
  "Hospital admissions and paperwork",
  "Reading prescriptions",
] as const;
/** Skills that make someone a specialised companion, for parents who need one. */
export const SPECIALISED_SKILLS = ["Caregiver or nursing training", "Dementia care", "Stroke or bedridden care"];

export const LANGUAGES = ["Bangla", "English", "Hindi or Urdu", "Sylheti", "Chittagonian"] as const;
export const EDUCATION = [
  "Secondary (SSC)",
  "Higher secondary (HSC)",
  "Diploma in nursing or health",
  "Bachelor's degree",
  "Master's degree or higher",
  "Other",
] as const;
export const AVAILABILITY = ["Full time", "Part time", "Weekends only"] as const;
export const GENDERS = ["Woman", "Man", "Prefer not to say"] as const;

/** The Dhaka areas we serve, with a rough centre for the map. */
export const AREAS: { name: string; lat: number; lng: number }[] = [
  { name: "Dhanmondi", lat: 23.7465, lng: 90.376 },
  { name: "Gulshan", lat: 23.7925, lng: 90.4078 },
  { name: "Banani", lat: 23.7937, lng: 90.4066 },
  { name: "Uttara", lat: 23.8759, lng: 90.3795 },
  { name: "Mirpur", lat: 23.8223, lng: 90.3654 },
  { name: "Mohammadpur", lat: 23.7662, lng: 90.3589 },
  { name: "Bashundhara", lat: 23.8193, lng: 90.4526 },
  { name: "Baridhara", lat: 23.8007, lng: 90.4214 },
  { name: "Lalmatia", lat: 23.7563, lng: 90.3688 },
  { name: "Old Dhaka", lat: 23.7104, lng: 90.4074 },
  { name: "Motijheel", lat: 23.733, lng: 90.4172 },
  { name: "Badda", lat: 23.7806, lng: 90.4265 },
];

/** What the office checks before an applicant becomes a companion. Every one must be ticked. */
export const CHECKS = [
  { id: "id", label: "National ID seen and matches" },
  { id: "references", label: "Both references called" },
  { id: "police", label: "Police clearance received" },
  { id: "interview", label: "Interview passed" },
] as const;
export type CheckId = (typeof CHECKS)[number]["id"];

export type ApplicationStatus = "interview" | "interviewed" | "approved" | "rejected";

/** What an applicant tells us. */
export interface ApplicationData {
  name: string;
  nid: string;
  dob: string;
  gender: string;
  phone: string;
  email: string;
  address: string;
  area: string;
  languages: string[];
  education: string;
  background: string;
  priorYears: number;
  skills: string[];
  availability: string;
  references: { name: string; relation: string; phone: string }[];
  emergencyContact: { name: string; phone: string };
  why: string;
}

export interface Application {
  id: string;
  /** Shown to the applicant, "AP-1042". */
  ref: string;
  status: ApplicationStatus;
  createdAt: string;
  /** Dhaka time, "2026-12-07T10:00". */
  interview: string;
  checks: Record<CheckId, boolean>;
  notes: string;
  decidedAt: string;
  decidedBy: string;
  data: ApplicationData;
}

/** A companion's own record, kept with their account. Only the office changes it, except name and username. */
export interface CompanionProfile {
  phone: string;
  /** What was checked before they started, in words. */
  checks: string;
  level: CompanionLevel;
  /** The day they joined Shongeachi, YYYY-MM-DD. */
  joined: string;
  nid?: string;
  dob?: string;
  gender?: string;
  address?: string;
  area?: string;
  languages?: string[];
  education?: string;
  background?: string;
  priorYears?: number;
  skills?: string[];
  availability?: string;
  emergencyContact?: { name: string; phone: string };
  /** Application reference, when they joined through the site. */
  ref?: string;
}

export const isSpecialised = (p: Pick<CompanionProfile, "skills" | "level">) =>
  p.level === "senior" || (p.skills ?? []).some((s) => SPECIALISED_SKILLS.includes(s));

/** Working days in Bangladesh are Sunday to Thursday. */
export const INTERVIEW_TIMES = ["10:00", "12:00", "15:00"];
