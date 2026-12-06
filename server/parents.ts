/*
  The parents' own screen. Each family has a short code (6 digits) that its parents type once on
  their phone; the phone then stays signed in for 180 days. The screen shows only who to call:
  999, the ambulance, the Shongeachi helpline, the care manager, family and the neighbour. Nothing
  else of the family's records can be read with the code, so a guessed code exposes little.
  The family sees the code on its profile; the owner can change it, which signs out every phone
  that used the old one.
*/
import { randomBytes, randomInt } from "node:crypto";
import type { ParentScreen } from "../src/data/types.ts";
import { sha, type Store } from "./db.ts";
import { Failure, text } from "./http.ts";

const DAY = 24 * 60 * 60_000;
/** How long a parent's phone stays signed in without being used. */
export const PARENT_IDLE = 180 * DAY;
export const PARENT_COOKIE = "sh_parent";

/** The two sample families have fixed codes, written in the README. */
export const SAMPLE_CODES: Record<string, string> = { rahman: "482913", chowdhury: "715264" };

/** "482 913" or "482913" → "482913"; anything else is refused. */
export function readCode(value: unknown) {
  const code = text(value, 20, "Type the code.").replace(/\D/g, "");
  if (code.length !== 6) throw new Failure(400, "The code has 6 numbers.");
  return code;
}

async function freshCode(store: Store) {
  for (;;) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    if (!(await store.one("SELECT 1 FROM parent_codes WHERE code = ?", code))) return code;
  }
}

/** The family's code, made the first time it is asked for. */
export async function parentCode(store: Store, family: string) {
  const row = await store.one<{ code: string }>("SELECT code FROM parent_codes WHERE family_id = ?", family);
  if (row) return row.code;
  const code =
    SAMPLE_CODES[family] && !(await store.one("SELECT 1 FROM parent_codes WHERE code = ?", SAMPLE_CODES[family]))
      ? SAMPLE_CODES[family]
      : await freshCode(store);
  await store.run("INSERT INTO parent_codes (family_id, code) VALUES (?, ?) ON CONFLICT (family_id) DO NOTHING", family, code);
  return (await store.one<{ code: string }>("SELECT code FROM parent_codes WHERE family_id = ?", family))!.code;
}

/** A new code. Phones signed in with the old one are signed out. */
export async function renewParentCode(store: Store, family: string) {
  const code = await freshCode(store);
  await store.run("INSERT INTO parent_codes (family_id, code) VALUES (?, ?) ON CONFLICT (family_id) DO UPDATE SET code = excluded.code", family, code);
  await store.run("DELETE FROM parent_sessions WHERE family_id = ?", family);
  return code;
}

/** Wrong codes from each address in the last hour. After 20, that address waits an hour. */
const wrong = new Map<string, number[]>();
const HOUR = 60 * 60_000;
export function checkWrongCodes(from: string) {
  const recent = (wrong.get(from) ?? []).filter((t) => Date.now() - t < HOUR);
  wrong.set(from, recent);
  if (recent.length >= 20) throw new Failure(429, "Too many wrong codes. Wait an hour, or call your family.");
}
export function noteWrongCode(from: string) {
  wrong.set(from, [...(wrong.get(from) ?? []), Date.now()]);
}

/** Signs a phone in with a code. Answers the family and the new session's token, or null for a wrong code. */
export async function parentSignIn(store: Store, code: string) {
  const row = await store.one<{ family_id: string }>("SELECT family_id FROM parent_codes WHERE code = ?", code);
  if (!row) return null;
  const token = randomBytes(32).toString("base64url");
  await store.run(
    "INSERT INTO parent_sessions (token_hash, family_id, created_at, seen_at) VALUES (?,?,?,?)",
    sha(token),
    row.family_id,
    Date.now(),
    Date.now(),
  );
  return { family: row.family_id, token };
}

/** The family a parent's phone is signed in to, or null. */
export async function parentFamily(store: Store, token: string | undefined) {
  if (!token) return null;
  const row = await store.one<{ family_id: string; seen_at: number }>("SELECT family_id, seen_at FROM parent_sessions WHERE token_hash = ?", sha(token));
  if (!row) return null;
  if (Date.now() - Number(row.seen_at) > PARENT_IDLE) {
    await store.run("DELETE FROM parent_sessions WHERE token_hash = ?", sha(token));
    return null;
  }
  if (Date.now() - Number(row.seen_at) > DAY) await store.run("UPDATE parent_sessions SET seen_at = ? WHERE token_hash = ?", Date.now(), sha(token));
  return row.family_id;
}

export async function parentSignOut(store: Store, token: string | undefined) {
  if (token) await store.run("DELETE FROM parent_sessions WHERE token_hash = ?", sha(token));
}

/** The first phone number in a line of text, like "Partner ambulance service, +880 1793-602588". */
const numberIn = (line: string) => line.match(/\+?\d[\d\s()-]{1,18}\d/)?.[0] ?? "";

/** What the parents' screen shows: who to call, most urgent first, and the next visit. */
export async function parentScreen(store: Store, family: string, now: string): Promise<ParentScreen> {
  const { family: f, people, elders, emergency, visits } = await store.profile(family);
  const ambulance = numberIn(emergency.ambulance);
  const next = visits
    .filter((v) => v.status === "scheduled" && v.date >= now.slice(0, 10))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
  const calls: ParentScreen["calls"] = [
    { id: "999", en: "Emergency: ambulance, police, fire", bn: "জরুরি সেবা", number: "999", urgent: true },
    ...(ambulance
      ? [
          {
            id: "ambulance",
            en: "Ambulance service",
            bn: "অ্যাম্বুলেন্স সেবা",
            name: emergency.ambulance.split(",")[0].replace(/\s*\(sample\)/, ""),
            number: ambulance,
          },
        ]
      : []),
    { id: "helpline", en: "Shongeachi helpline, day and night", bn: "সঙ্গে আছি হেল্পলাইন", number: people.desk.phone },
  ];
  const person = (id: string, en: string, bn: string, p: { name: string; phone: string; where?: string }) =>
    p.name && p.phone && p.name !== "Not assigned yet" ? [{ id, en, bn, name: [p.name, p.where].filter(Boolean).join(", "), number: p.phone }] : [];
  calls.push(
    ...person("manager", "Your care manager", "আপনার কেয়ার ম্যানেজার", people.manager),
    ...person("daughter", "Family", "পরিবার", people.daughter),
    ...person("son", "Family", "পরিবার", people.son),
    ...person("neighbour", "Neighbour", "প্রতিবেশী", people.neighbour),
    { id: "health", en: "Health advice, government line", bn: "স্বাস্থ্য বাতায়ন", number: "16263" },
  );
  return {
    family: f.name,
    elders: [elders.amma, elders.abba].map((e) => ({ name: e.name, banglaName: e.banglaName })),
    calls: calls.filter((c) => c.number),
    ...(next ? { nextVisit: { date: next.date, time: next.time, carer: next.carer } } : {}),
  };
}
