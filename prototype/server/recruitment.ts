/*
  Becoming a companion. Anyone may apply on the site and choose an interview time. The office
  interviews them, checks their ID, references and police clearance, and only then approves them:
  that makes their care manager account, with an experience tag (Novice, Experienced or Senior Companion).
*/
import {
  AVAILABILITY,
  CHECKS,
  EDUCATION,
  GENDERS,
  INTERVIEW_TIMES,
  LANGUAGES,
  LEVELS,
  SKILLS,
  suggestLevel,
  type Application,
  type ApplicationData,
  type CheckId,
  type CompanionLevel,
  type CompanionProfile,
} from "../src/data/companions.ts";
import type { Input, OfficeAction } from "./actions.ts";
import type { Store } from "./db.ts";
import { Failure, oneOf, rows, text } from "./http.ts";
import { isEmail } from "./mail.ts";

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** 0 is Sunday. Bangladesh's weekend is Friday and Saturday. */
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Interview times over the next 10 working days, from tomorrow, Dhaka time. */
export function interviewTimes(now: string) {
  const times: string[] = [];
  for (let day = 1, found = 0; found < 10 && day < 20; day++) {
    const date = addDays(now.slice(0, 10), day);
    if ([5, 6].includes(weekdayOf(date))) continue;
    found++;
    for (const time of INTERVIEW_TIMES) times.push(`${date}T${time}`);
  }
  return times;
}

/** The interview times nobody has taken. */
export async function openTimes(store: Store, now: string) {
  const taken = new Set((await store.all<{ interview: string }>("SELECT interview FROM applications WHERE status = 'interview'")).map((r) => r.interview));
  return interviewTimes(now).filter((t) => !taken.has(t));
}

const list = <T extends string>(value: unknown, allowed: readonly T[]) => (Array.isArray(value) ? value.filter((v): v is T => allowed.includes(v as T)) : []);
const phone = (value: unknown, missing: string) => {
  const result = text(value, 30, missing);
  if (!/^\+?[\d\s()-]{7,20}$/.test(result)) throw new Failure(400, missing);
  return result;
};

/** Checks everything an applicant sends. The messages are shown next to the form. */
export function readApplication(input: Input, now: string): ApplicationData {
  const nid = text(input.nid, 20, "Enter your national ID number.").replace(/\s/g, "");
  if (!/^(\d{10}|\d{13}|\d{17})$/.test(nid)) throw new Failure(400, "A national ID number has 10, 13 or 17 digits.");
  const dob = text(input.dob, 10, "Enter your date of birth.");
  const age = Number(now.slice(0, 4)) - Number(dob.slice(0, 4)) - (now.slice(5, 10) < dob.slice(5, 10) ? 1 : 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !(age >= 20 && age <= 70))
    throw new Failure(400, "Companions are between 20 and 70 years old. Check your date of birth.");
  const email = text(input.email, 120, "Enter your email address.").toLowerCase();
  if (!isEmail(email)) throw new Failure(400, "Enter an email address like name@example.com.");
  const references = rows(input.references, 2).map((r) => ({
    name: text(r.name, 80, "Give two references: people who know your work, not family."),
    relation: text(r.relation, 60, "Say how each reference knows you."),
    phone: phone(r.phone, "Give a phone number for each reference."),
  }));
  if (references.length < 2) throw new Failure(400, "Give two references: people who know your work, not family.");
  const emergency = (input.emergencyContact && typeof input.emergencyContact === "object" ? input.emergencyContact : {}) as Input;
  const priorYears = Math.round(Number(input.priorYears));
  if (!(priorYears >= 0 && priorYears <= 50)) throw new Failure(400, "Enter your years of care work, or 0.");
  const languages = list(input.languages, LANGUAGES);
  if (!languages.length) throw new Failure(400, "Choose the languages you speak.");
  return {
    name: text(input.name, 80, "Enter your full name, as on your ID."),
    nid,
    dob,
    gender: oneOf(input.gender, GENDERS),
    phone: phone(input.phone, "Enter your mobile number."),
    email,
    address: text(input.address, 200, "Enter your present address."),
    area: text(input.area, 40, "Choose the area you live in."),
    languages,
    education: oneOf(input.education, EDUCATION),
    background: text(input.background, 1500, "Tell us about your work so far."),
    priorYears,
    skills: list(input.skills, SKILLS),
    availability: oneOf(input.availability, AVAILABILITY),
    references,
    emergencyContact: {
      name: text(emergency.name, 80, "Give someone we can call in an emergency."),
      phone: phone(emergency.phone, "Give your emergency contact's phone number."),
    },
    why: text(input.why, 1000),
  };
}

type Row = {
  id: string;
  ref: string;
  status: Application["status"];
  interview: string;
  data: string;
  checks: string;
  notes: string;
  created_at: string;
  decided_at: string;
  decided_by: string;
};
const toApplication = (r: Row): Application => ({
  id: r.id,
  ref: r.ref,
  status: r.status,
  interview: r.interview,
  createdAt: r.created_at,
  checks: { id: false, references: false, police: false, interview: false, ...JSON.parse(r.checks) },
  notes: r.notes,
  decidedAt: r.decided_at,
  decidedBy: r.decided_by,
  data: JSON.parse(r.data) as ApplicationData,
});

/** Every application, newest first, for the office. */
export async function listApplications(store: Store) {
  return (await store.all<Row>("SELECT * FROM applications ORDER BY n DESC LIMIT 200")).map(toApplication);
}

/** Saves a new application. The interview time must still be free. */
export async function addApplication(store: Store, now: string, data: ApplicationData, interview: string) {
  if (!(await openTimes(store, now)).includes(interview)) throw new Failure(409, "That interview time has just been taken. Choose another.");
  if (await store.one("SELECT 1 FROM applications WHERE email = ? AND status IN ('interview', 'interviewed')", data.email))
    throw new Failure(409, "There is already an application for this email. We will be in touch about it.");
  if (await store.one("SELECT 1 FROM users WHERE contact = ?", data.email)) throw new Failure(409, "This email already has an account. Sign in instead.");
  const n = (await store.one<{ n: number }>("SELECT COUNT(*) AS n FROM applications"))!.n;
  const ref = `AP-${1001 + n}`;
  await store.run(
    "INSERT INTO applications (id, ref, status, email, interview, data, created_at) VALUES (?,?,?,?,?,?,?)",
    crypto.randomUUID(),
    ref,
    "interview",
    data.email,
    interview,
    JSON.stringify(data),
    now,
  );
  await store.audit(now, data.name, `Applied to be a companion (${ref}), interview ${interview.replace("T", " ")}`);
  return ref;
}

async function applicationOf(store: Store, id: unknown) {
  const row = await store.one<Row>("SELECT * FROM applications WHERE id = ?", text(id, 60));
  if (!row) throw new Failure(404, "We can't find that application.");
  return toApplication(row);
}
const open = (a: Application) => {
  if (a.status === "approved" || a.status === "rejected") throw new Failure(409, "This application has already been decided.");
};

/** A username nobody has: the first name, then a number if needed. */
export async function freeUsername(store: Store, name: string) {
  const base = (name.toLowerCase().split(/\s+/)[0] ?? "").replace(/[^a-z0-9]/g, "").slice(0, 20) || "companion";
  for (let i = 0; ; i++) {
    const candidate = i === 0 ? base : `${base}${i + 1}`;
    if (candidate.length >= 3 && !(await store.one("SELECT 1 FROM users WHERE lower(username) = ? OR contact = ?", candidate, candidate))) return candidate;
  }
}

const fmt = (at: string) => at.replace("T", " at ");

export const RECRUITMENT_ACTIONS: Record<string, OfficeAction> = {
  /** A new interview time, when the applicant asks or the office cannot make it. */
  "application.reschedule": {
    roles: ["admin"],
    async run({ store, user, now, notify }, input) {
      const a = await applicationOf(store, input.id);
      open(a);
      const interview = text(input.interview, 16, "Choose an interview time.");
      if (!(await openTimes(store, now)).includes(interview)) throw new Failure(409, "That interview time is not free. Choose another.");
      await store.run("UPDATE applications SET interview = ?, status = 'interview' WHERE id = ?", interview, a.id);
      await store.audit(now, user.name, `Moved ${a.data.name}'s interview (${a.ref}) to ${fmt(interview)}`);
      notify?.(a.data.email, "Your Shongeachi interview has moved", `Your interview is now on ${fmt(interview)} (Dhaka time). Reference ${a.ref}.`);
    },
  },
  /** The office's checks and notes. Ticking "Interview passed" marks the interview as held. */
  "application.check": {
    roles: ["admin"],
    async run({ store, user, now }, input) {
      const a = await applicationOf(store, input.id);
      open(a);
      const given = (input.checks && typeof input.checks === "object" ? input.checks : {}) as Record<string, unknown>;
      const checks = Object.fromEntries(CHECKS.map((c) => [c.id, given[c.id] === true])) as Record<CheckId, boolean>;
      const notes = text(input.notes, 2000);
      const held = input.held === true || checks.interview;
      await store.run(
        "UPDATE applications SET checks = ?, notes = ?, status = ? WHERE id = ?",
        JSON.stringify(checks),
        notes,
        held ? "interviewed" : a.status,
        a.id,
      );
      const ticked = CHECKS.filter((c) => checks[c.id]).map((c) => c.label.toLowerCase());
      await store.audit(now, user.name, `Updated the checks for ${a.data.name} (${a.ref}): ${ticked.length ? ticked.join(", ") : "none ticked"}`);
    },
  },
  /** Only after every check: makes the companion's account, with their tag. */
  "application.approve": {
    roles: ["admin"],
    async run({ store, user, now, notify, site }, input) {
      const a = await applicationOf(store, input.id);
      open(a);
      const missing = CHECKS.filter((c) => !a.checks[c.id]);
      if (missing.length) throw new Failure(409, `Before approving, tick every check. Still to do: ${missing.map((c) => c.label.toLowerCase()).join(", ")}.`);
      const level = oneOf<CompanionLevel>(
        input.level ?? suggestLevel(a.data.priorYears),
        LEVELS.map((l) => l.id),
      );
      if (await store.one("SELECT 1 FROM users WHERE contact = ?", a.data.email)) throw new Failure(409, "An account with this email already exists.");
      const id = `c-${crypto.randomUUID().slice(0, 8)}`;
      const { name, email, references: _references, why: _why, ...rest } = a.data;
      const profile: CompanionProfile = {
        ...rest,
        level,
        joined: now.slice(0, 10),
        checks: `National ID, both references and police clearance checked. Interviewed ${a.interview.slice(0, 10)}.`,
        ref: a.ref,
      };
      await store.run(
        "INSERT INTO users (id, name, contact, role, title, profile, username) VALUES (?,?,?,'carer','Care manager',?,?)",
        id,
        name,
        email,
        JSON.stringify(profile),
        await freeUsername(store, name),
      );
      await store.run("UPDATE applications SET status = 'approved', decided_at = ?, decided_by = ?, user_id = ? WHERE id = ?", now, user.name, id, a.id);
      await store.audit(now, user.name, `Approved ${name} (${a.ref}) as a companion, ${LEVELS.find((l) => l.id === level)!.label}`);
      notify?.(
        email,
        "Welcome to Shongeachi",
        `You have been approved as a Shongeachi companion.\n\nTo sign in, open ${site ?? ""}/#/signin, choose "Email me a link" and type ${email}. Then choose a password.\n\nThe office will call you about your first families.`,
      );
    },
  },
  "application.reject": {
    roles: ["admin"],
    async run({ store, user, now, notify }, input) {
      const a = await applicationOf(store, input.id);
      open(a);
      const reason = text(input.reason, 500, "Write the reason, for the record. It is not sent to the applicant.");
      await store.run(
        "UPDATE applications SET status = 'rejected', decided_at = ?, decided_by = ?, notes = ? WHERE id = ?",
        now,
        user.name,
        [a.notes, `Not approved: ${reason}`].filter(Boolean).join("\n"),
        a.id,
      );
      await store.audit(now, user.name, `Did not approve ${a.data.name} (${a.ref})`);
      notify?.(
        a.data.email,
        "Your Shongeachi application",
        `Thank you for applying (${a.ref}). We are not able to offer you a place as a companion this time.`,
      );
    },
  },
};
