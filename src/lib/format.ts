import { BDT_PER_USD } from "../data/plans.ts";
import { bnClock, bnDigits, getLang } from "../i18n/lang.ts";

/* The server always writes English; only the screens ever switch this to Bangla. */
const bn = () => getLang() === "bn";
const num = (text: string) => (bn() ? bnDigits(text) : text);

export const DHAKA = "Asia/Dhaka";

export const CITIES = [
  { id: "toronto", label: "Toronto", tz: "America/Toronto" },
  { id: "london", label: "London", tz: "Europe/London" },
  { id: "dubai", label: "Dubai", tz: "Asia/Dubai" },
  { id: "sydney", label: "Sydney", tz: "Australia/Sydney" },
  { id: "newyork", label: "New York", tz: "America/New_York" },
] as const;

export type CityId = (typeof CITIES)[number]["id"];

export const cityById = (id: CityId) => CITIES.find((c) => c.id === id) ?? CITIES[0];

/** A wall-clock time in Dhaka (UTC+6, no daylight saving) as an instant. */
export function atDhaka(date: string, time = "00:00"): Date {
  return new Date(`${date}T${time.padStart(5, "0")}:00+06:00`);
}

/** Parses "2026-12-02T15:10" (Dhaka wall clock). */
export function dhakaStamp(stamp: string): Date {
  const [d, t] = stamp.split("T");
  return atDhaka(d, t ?? "00:00");
}

/** Whole minutes from one Dhaka stamp to a later one; 0 if it isn't later. */
export const minutesBetween = (from: string, to: string) => Math.max(0, Math.floor((dhakaStamp(to).getTime() - dhakaStamp(from).getTime()) / 60_000));

export function time(d: Date, tz: string = DHAKA): string {
  if (bn()) {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
    const at = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
    return bnClock(Number(at("hour")), at("minute"));
  }
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true })
    .format(d)
    .replace(/^0:/, "12:")
    .replace(/\s(?=[ap]m)/, " "); // never leave "am" alone on the next line
}

export function weekday(d: Date, tz: string = DHAKA, long = false): string {
  return new Intl.DateTimeFormat(bn() ? "bn-BD" : "en-GB", { timeZone: tz, weekday: long ? "long" : "short" }).format(d);
}

/** "4 Dec" */
export function dayMonth(date: string): string {
  return new Intl.DateTimeFormat(bn() ? "bn-BD" : "en-GB", { timeZone: DHAKA, day: "numeric", month: bn() ? "long" : "short" }).format(
    atDhaka(date.slice(0, 10), "12:00"),
  );
}

/** "Wed 9 Dec" */
export function dayLong(date: string): string {
  return `${weekday(atDhaka(date.slice(0, 10), "12:00"))} ${dayMonth(date)}`;
}

/** "2 Dec, 3:10 pm" */
export function stamp(value: string): string {
  return `${dayMonth(value)}, ${time(dhakaStamp(value))}`;
}

/** Hours between two zones at a given instant, e.g. Toronto against Dhaka in December is -11. */
export function hoursFromDhaka(tz: string, at: Date): number {
  const wall = (zone: string) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(at);
    const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"));
  };
  return (wall(tz) - wall(DHAKA)) / 3_600_000;
}

export function taka(amount: number): string {
  return `${amount < 0 ? "−" : ""}৳${num(Math.abs(amount).toLocaleString("en-IN"))}`;
}

export function aboutUsd(amount: number): string {
  const dollars = num(String(Math.round(amount / BDT_PER_USD)));
  return bn() ? `প্রায় US$${dollars}` : `about US$${dollars}`;
}

export function usd(amount: number): string {
  return `US$${num(String(Number.isInteger(amount) ? amount : amount.toFixed(2)))}`;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((atDhaka(to).getTime() - atDhaka(from).getTime()) / 86_400_000);
}
