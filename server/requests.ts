/*
  A companion's record is the office's to keep (Fixes.md, companion profile). The companion
  changes their own name and username on their account page; for a new phone number they ask the
  office, which approves or declines it. Everything else (level, skills, area, checks) the
  administrator changes here.
*/
import { AREAS, AVAILABILITY, LEVELS, SKILLS, type CompanionLevel, type CompanionProfile } from "../src/data/companions.ts";
import type { StaffRequest } from "../src/data/types.ts";
import type { OfficeAction } from "./actions.ts";
import { companionProfile, type Store } from "./db.ts";
import { Failure, oneOf, text } from "./http.ts";

/** Bangladeshi mobile numbers, written as people write them: 01711-000000 or +880 1711 000000. */
export function phoneNumber(value: unknown) {
  const phone = text(value, 30, "Enter the new phone number.");
  const digits = phone.replace(/[\s()-]/g, "");
  if (!/^(\+?880|0)1[3-9]\d{8}$/.test(digits)) throw new Failure(400, "Enter a Bangladeshi mobile number, like 01711-000000.");
  return phone;
}

interface Row {
  id: string;
  user_id: string;
  name: string;
  kind: string;
  data: string;
  status: StaffRequest["status"];
  at: string;
  decided_at: string;
  decided_by: string;
  note: string;
}

const COLUMNS = "r.id, r.user_id, u.name, r.kind, r.data, r.status, r.at, r.decided_at, r.decided_by, r.note";
const fromRow = (r: Row): StaffRequest => {
  const data = JSON.parse(r.data) as { phone: string; was: string; reason: string };
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    kind: "phone",
    phone: data.phone,
    was: data.was,
    reason: data.reason,
    status: r.status,
    at: r.at,
    decidedAt: r.decided_at,
    decidedBy: r.decided_by,
    note: r.note,
  };
};

/** The office: open requests first, then the last 20 decided. A companion: their own. */
export async function listRequests(store: Store, userId?: string): Promise<StaffRequest[]> {
  const rows = userId
    ? await store.all<Row>(`SELECT ${COLUMNS} FROM staff_requests r JOIN users u ON u.id = r.user_id WHERE r.user_id = ? ORDER BY r.n DESC LIMIT 10`, userId)
    : await store.all<Row>(`SELECT ${COLUMNS} FROM staff_requests r JOIN users u ON u.id = r.user_id ORDER BY r.status = 'open' DESC, r.n DESC LIMIT 40`);
  return rows.map(fromRow);
}

async function carerOf(store: Store, id: unknown) {
  const row = await store.one<{ id: string; name: string; contact: string; profile: string; created_at: Date }>(
    "SELECT id, name, contact, profile, created_at FROM users WHERE id = ? AND role = 'carer'",
    typeof id === "string" ? id : "",
  );
  if (!row) throw new Failure(404, "That companion could not be found.");
  return { ...row, record: companionProfile(row.profile, new Date(row.created_at).toISOString().slice(0, 10)) };
}

async function saveRecord(store: Store, id: string, record: CompanionProfile) {
  await store.run("UPDATE users SET profile = ? WHERE id = ?", JSON.stringify(record), id);
}

async function openRequest(store: Store, id: unknown) {
  const row = await store.one<Row>(`SELECT ${COLUMNS} FROM staff_requests r JOIN users u ON u.id = r.user_id WHERE r.id = ?`, typeof id === "string" ? id : "");
  if (!row) throw new Failure(404, "That request could not be found.");
  if (row.status !== "open") throw new Failure(409, "This request has already been decided.");
  return row;
}

export const REQUEST_ACTIONS: Record<string, OfficeAction> = {
  /** A companion asks for their phone number to be changed. One open request at a time. */
  "phone.request": {
    roles: ["carer"],
    async run({ store, user, now }, input) {
      const phone = phoneNumber(input.phone);
      const reason = text(input.reason, 300, "Say why the number is changing, for the office.");
      const me = await carerOf(store, user.id);
      if (phone.replace(/\D/g, "").slice(-10) === me.record.phone.replace(/\D/g, "").slice(-10))
        throw new Failure(400, "That is the number the office has already.");
      if (await store.one("SELECT 1 FROM staff_requests WHERE user_id = ? AND status = 'open'", user.id))
        throw new Failure(409, "You have asked already. The office will answer that first.");
      await store.run(
        "INSERT INTO staff_requests (id, user_id, kind, data, status, at) VALUES (?,?,?,?,?,?)",
        `SR-${crypto.randomUUID().slice(0, 8)}`,
        user.id,
        "phone",
        JSON.stringify({ phone, was: me.record.phone, reason }),
        "open",
        now,
      );
      await store.audit(now, user.name, "Asked the office to change their phone number");
    },
  },

  "phone.approve": {
    roles: ["admin"],
    async run({ store, user, now, notify }, input) {
      const r = await openRequest(store, input.id);
      const data = JSON.parse(r.data) as { phone: string };
      const carer = await carerOf(store, r.user_id);
      await saveRecord(store, carer.id, { ...carer.record, phone: data.phone });
      await store.run("UPDATE staff_requests SET status = 'approved', decided_at = ?, decided_by = ? WHERE id = ?", now, user.name, r.id);
      await store.audit(now, user.name, `Changed ${carer.name}'s phone number, as they asked`);
      notify?.(
        carer.contact,
        "Your phone number is changed",
        `The office has changed your phone number to ${data.phone}. Families and the desk now see this number.`,
      );
    },
  },

  "phone.decline": {
    roles: ["admin"],
    async run({ store, user, now, notify }, input) {
      const r = await openRequest(store, input.id);
      const note = text(input.note, 300, "Say why, so the companion knows what to do.");
      const carer = await carerOf(store, r.user_id);
      await store.run("UPDATE staff_requests SET status = 'declined', decided_at = ?, decided_by = ?, note = ? WHERE id = ?", now, user.name, note, r.id);
      await store.audit(now, user.name, `Did not change ${carer.name}'s phone number: ${note}`);
      notify?.(carer.contact, "Your phone number was not changed", `The office did not change your phone number.\n\n${note}`);
    },
  },

  /** The administrator keeps a companion's record: level, phone, area, skills, availability and checks. */
  "carer.update": {
    roles: ["admin"],
    async run({ store, user, now }, input) {
      const carer = await carerOf(store, input.id);
      const level = oneOf<CompanionLevel>(
        input.level,
        LEVELS.map((l) => l.id),
      );
      const area = input.area
        ? oneOf(
            input.area,
            AREAS.map((a) => a.name),
          )
        : "";
      const skills = Array.isArray(input.skills) ? input.skills.filter((s): s is string => (SKILLS as readonly string[]).includes(s as string)) : [];
      const availability = input.availability ? oneOf(input.availability, AVAILABILITY) : undefined;
      const next: CompanionProfile = {
        ...carer.record,
        level,
        // Sample numbers are placeholders; a number is checked only when it changes.
        phone: text(input.phone, 30) === carer.record.phone ? carer.record.phone : phoneNumber(input.phone),
        area,
        skills,
        availability,
        checks: text(input.checks, 300),
      };
      const changed = (Object.keys(next) as (keyof CompanionProfile)[]).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(carer.record[k]));
      if (!changed.length) return;
      await saveRecord(store, carer.id, next);
      await store.audit(now, user.name, `Changed ${carer.name}'s record: ${changed.join(", ")}`);
    },
  },
};
