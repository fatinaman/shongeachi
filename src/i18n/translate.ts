/*
  English on screen to Bangla. The English text is the key, so screens, sample data and history
  stored by the server are all translated at the moment they are shown. Text with no entry stays
  in English and is listed in window.__missing, so gaps can be found by walking the screens.
*/
import { CARE_TEXT } from "./bn-care";
import { DATA_TEXT } from "./bn-data";
import { COMMON } from "./bn-common";
import { FAMILY_TEXT } from "./bn-family";
import { PUBLIC_TEXT } from "./bn-public";
import { STAFF_TEXT } from "./bn-staff";
import { ACCOUNTS_TEXT, COMPANIONS_TEXT } from "./bn-accounts";
import { BOOKING_TEXT } from "./bn-booking";
import { OFFICE_TEXT } from "./bn-office";
import { PROFILE_TEXT } from "./bn-profile";
import { bnClock, bnDigits, getLang } from "./lang";

const exact = new Map<string, string>();
const anyCase = new Map<string, string>();
const patterns: { match: RegExp; names: string[]; out: string; weight: number }[] = [];

for (const row of [COMMON, CARE_TEXT, FAMILY_TEXT, PUBLIC_TEXT, STAFF_TEXT, DATA_TEXT, ACCOUNTS_TEXT, COMPANIONS_TEXT, BOOKING_TEXT, OFFICE_TEXT, PROFILE_TEXT]
  .join("\n")
  .split("\n")) {
  const at = row.indexOf(" | ");
  if (at < 0) continue;
  const en = row.slice(0, at);
  const bn = row.slice(at + 3);
  if (!/\{[a-j]\}/.test(en)) {
    exact.set(en, bn);
    anyCase.set(en.toLowerCase(), bn);
    continue;
  }
  const weight = en.replace(/\{[a-j]\}/g, "").replace(/[^A-Za-z]/g, "").length;
  // "{a} am" would swallow ordinary words. Times are read by their own rule below.
  if (/^\{a\} [ap]m$/.test(en)) continue;
  const names: string[] = [];
  const source = en.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{([a-j])\}/g, (_, name: string) => (names.push(name), "(.*?)"));
  patterns.push({ match: new RegExp(`^${source}$`), names, out: bn, weight });
}
// The most specific pattern gets the first try.
patterns.sort((a, b) => b.weight - a.weight);

const MONTHS: Record<string, string> = {
  Jan: "জানুয়ারি",
  Feb: "ফেব্রুয়ারি",
  Mar: "মার্চ",
  Apr: "এপ্রিল",
  May: "মে",
  Jun: "জুন",
  Jul: "জুলাই",
  Aug: "আগস্ট",
  Sep: "সেপ্টেম্বর",
  Oct: "অক্টোবর",
  Nov: "নভেম্বর",
  Dec: "ডিসেম্বর",
};
const DAYS: Record<string, string> = { Sun: "রবি", Mon: "সোম", Tue: "মঙ্গল", Wed: "বুধ", Thu: "বৃহঃ", Fri: "শুক্র", Sat: "শনি" };

const done = new Map<string, string | null>();

/** The Bangla for one piece of text, or null when there is none. */
function look(text: string): string | null {
  // Phone numbers, codes of the web and addresses stay as they are.
  if (/^\+\d|@|^https?:/.test(text)) return text;
  if (!/[A-Za-z]/.test(text) || /^[A-Z]{2}$/.test(text)) return bnDigits(text);
  let found = done.get(text);
  if (found !== undefined) return found;
  done.set(text, null);
  // An exact line wins over a pattern, also with a full stop after it ("Reminder call to Amma.").
  const bare = text.endsWith(".") ? exact.get(text.slice(0, -1)) : undefined;
  found =
    exact.get(text) ??
    (bare ? `${bare}।` : undefined) ??
    shaped(text) ??
    anyCase.get(text.toLowerCase()) ??
    stopped(text) ??
    parts(text, /(?<=[.?!]) +/, " ") ??
    parts(text, /, /, ", ");
  done.set(text, found);
  return found;
}

/** A known line with a full stop after it, such as "Morning." */
function stopped(text: string): string | null {
  const inside = /^(.+)\.$/.exec(text);
  const found = inside && look(inside[1]);
  return found ? `${found}।` : null;
}

function shaped(text: string): string | null {
  const date = /^(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat) )?(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?: (\d{4}))?$/.exec(text);
  if (date) return `${date[1] ? `${DAYS[date[1]]} ` : ""}${bnDigits(date[2])} ${MONTHS[date[3]]}${date[4] ? ` ${bnDigits(date[4])}` : ""}`;
  const clock = /^(\d{1,2}):(\d\d) ?(am|pm)$/.exec(text);
  if (clock) return bnClock((Number(clock[1]) % 12) + (clock[3] === "pm" ? 12 : 0), clock[2]);
  const hour = /^(\d{1,2}) ?(am|pm)$/.exec(text);
  if (hour) return bnClock((Number(hour[1]) % 12) + (hour[2] === "pm" ? 12 : 0), "00").replace(":০০", "টা");
  // A full stop after the sentence is not part of the last name in it ("Told Farhan and Mitu.").
  const bare = text.endsWith(".") ? text.slice(0, -1) : null;
  for (const p of patterns) {
    for (const [form, end] of bare
      ? ([
          [bare, "।"],
          [text, ""],
        ] as const)
      : ([[text, ""]] as const)) {
      const hit = p.match.exec(form);
      if (hit) return p.out.replace(/\{([a-j])\}/g, (_, name: string) => word(hit[p.names.indexOf(name) + 1] ?? "")) + end;
    }
  }
  return null;
}

/** Several sentences, or a list: used only when every part is known. */
function parts(text: string, at: RegExp, join: string): string | null {
  const pieces = text.split(at);
  if (pieces.length < 2) return null;
  const out = pieces.map(look);
  return out.every((p) => p !== null) ? out.join(join) : null;
}

/** A name or value inside a longer line. Anything unknown (a medicine, typed words) is left alone. */
const word = (value: string) => (value ? (look(value) ?? value) : value);

export function translate(text: string): string {
  if (getLang() !== "bn") return text;
  const core = text.trim();
  if (!core) return text;
  const found = look(core.replace(/\s+/g, " "));
  if (found === null) {
    if (typeof window !== "undefined") ((window as { __missing?: Set<string> }).__missing ??= new Set()).add(core);
    return text;
  }
  return text.replace(core, () => found);
}
