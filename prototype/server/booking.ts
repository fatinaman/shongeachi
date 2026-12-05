/*
  Booking care. A son or daughter fills in the public form: their account, both parents' details
  and needs, the plan and a first visit. That makes their account and a request. The office then
  chooses a companion (within the 10-parent limit, and a specialised one where the parents need
  it) and confirms the first visit: only then is the family made, with its profile filled in
  from the booking.
*/
import {
  ASSISTANCE,
  COMPANION_GENDER,
  CONDITIONS,
  MEMORY,
  MOBILITY,
  needsSpecialist,
  RELATIONS,
  TIMES_OF_DAY,
  VISIT_LENGTHS,
  type Booking,
  type BookingData,
  type ParentDetails,
} from "../src/data/booking.ts";
import { ELDERS_PER_FAMILY, isSpecialised, MAX_ELDERS } from "../src/data/companions.ts";
import { PLANS } from "../src/data/plans.ts";
import type { Cycle, ElderId, FamilyProfile, PlanId } from "../src/data/types.ts";
import type { Input, OfficeAction } from "./actions.ts";
import { companionProfile, type Store } from "./db.ts";
import { Failure, oneOf, text } from "./http.ts";
import { isEmail } from "./mail.ts";

const list = (value: unknown, allowed: readonly string[]) => (Array.isArray(value) ? value.filter((v): v is string => allowed.includes(v as string)) : []);
const phone = (value: unknown, missing: string, required = true) => {
  const result = text(value, 30, required ? missing : undefined);
  if (result && !/^\+?[\d\s()-]{7,20}$/.test(result)) throw new Failure(400, missing);
  return result;
};
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function readParent(value: unknown, who: "mother" | "father"): ParentDetails {
  const p = (value && typeof value === "object" ? value : {}) as Input;
  const age = Math.round(Number(p.age));
  if (!(age >= 50 && age <= 120)) throw new Failure(400, `Enter your ${who}'s age. We serve parents aged 50 and over.`);
  const memory = oneOf(p.memory, MEMORY);
  // SRS BR-12: not at launch.
  if (memory === "Advanced dementia")
    throw new Failure(
      400,
      "We can't yet look after a parent with advanced dementia safely, so we can't take this booking. Call the desk and we will help you find who can.",
    );
  const techLevel = Math.round(Number(p.techLevel));
  if (!(techLevel >= 1 && techLevel <= 5)) throw new Failure(400, "Choose what your parent can do with a phone.");
  return {
    name: text(p.name, 80, `Enter your ${who}'s full name.`),
    call: text(p.call, 30) || (who === "mother" ? "Amma" : "Abba"),
    age,
    phone: phone(p.phone, `Enter your ${who}'s phone number, so we can call them.`),
    conditions: list(p.conditions, CONDITIONS),
    otherConditions: text(p.otherConditions, 300),
    allergies: text(p.allergies, 200),
    mobility: oneOf(p.mobility, MOBILITY),
    memory,
    assistance: list(p.assistance, ASSISTANCE),
    careNeeds: text(p.careNeeds, 1000),
    techLevel,
  };
}

/** Checks everything the booking form sends. `now` is Dhaka time. */
export function readBooking(input: Input, now: string): BookingData {
  const owner = (input.owner && typeof input.owner === "object" ? input.owner : {}) as Input;
  const email = text(owner.email, 120, "Enter your email address.").toLowerCase();
  if (!isEmail(email)) throw new Failure(400, "Enter an email address like name@example.com.");
  const firstVisit = text(input.firstVisit, 10, "Choose a day for the first visit.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstVisit) || firstVisit <= now.slice(0, 10) || firstVisit > addDays(now.slice(0, 10), 60))
    throw new Failure(400, "Choose a first visit from tomorrow up to two months ahead.");
  const extraHours = Math.round(Number(input.extraHours ?? 0));
  if (!(extraHours >= 0 && extraHours <= 60)) throw new Failure(400, "Extra hours a month: a number from 0 to 60.");
  const data: BookingData = {
    plan: oneOf<PlanId>(
      input.plan,
      PLANS.map((p) => p.id),
    ),
    cycle: oneOf<Cycle>(input.cycle ?? "monthly", ["monthly", "quarterly", "yearly"]),
    owner: {
      name: text(owner.name, 80, "Enter your full name."),
      email,
      phone: phone(owner.phone, "Enter your phone or WhatsApp number."),
      city: text(owner.city, 60, "Enter the city you live in."),
      relation: oneOf(owner.relation, RELATIONS),
    },
    home: text(input.home, 200, "Enter your parents' home address in Dhaka."),
    area: text(input.area, 40, "Choose your parents' area."),
    landmark: text(input.landmark, 120),
    amma: readParent(input.amma, "mother"),
    abba: readParent(input.abba, "father"),
    visitLength: oneOf(
      input.visitLength,
      VISIT_LENGTHS.map((v) => v.id),
    ),
    extraHours,
    firstVisit,
    timeOfDay: oneOf(input.timeOfDay, TIMES_OF_DAY),
    companionGender: oneOf(input.companionGender ?? "No preference", COMPANION_GENDER),
    specialised: input.specialised === true,
    decisionMaker: text(input.decisionMaker, 120),
    notes: text(input.notes, 1500),
  };
  if ([data.amma, data.abba].some((p) => p.memory.startsWith("Mild dementia")) && !data.decisionMaker)
    throw new Failure(400, "A parent with dementia needs a named person who decides for them. Enter their name and relation.");
  return data;
}

type Row = {
  id: string;
  ref: string;
  user_id: string;
  status: Booking["status"];
  data: string;
  specialised: boolean;
  family_id: string | null;
  created_at: string;
  decided_at: string;
  decided_by: string;
  visit: string;
  carer: string;
  note: string;
};
const toBooking = (r: Row): Booking => ({
  id: r.id,
  ref: r.ref,
  status: r.status,
  createdAt: r.created_at,
  data: JSON.parse(r.data) as BookingData,
  specialised: r.specialised,
  familyId: r.family_id,
  decidedAt: r.decided_at,
  decidedBy: r.decided_by,
  visit: r.visit,
  carer: r.carer,
  note: r.note,
});

/** The office sees every booking; a family account sees its own. */
export async function listBookings(store: Store, user: { id: string; role: string }) {
  const rows =
    user.role === "admin"
      ? await store.all<Row>("SELECT * FROM bookings ORDER BY n DESC LIMIT 200")
      : await store.all<Row>("SELECT * FROM bookings WHERE user_id = ? ORDER BY n DESC", user.id);
  return rows.map(toBooking);
}

/** Saves a request for the account just made. */
export async function addBooking(store: Store, now: string, userId: string, data: BookingData) {
  const n = (await store.one<{ n: number }>("SELECT COUNT(*) AS n FROM bookings"))!.n;
  const ref = `BK-${2001 + n}`;
  await store.run(
    "INSERT INTO bookings (id, ref, status, user_id, data, specialised, created_at) VALUES (?,?,?,?,?,?,?)",
    crypto.randomUUID(),
    ref,
    "requested",
    userId,
    JSON.stringify(data),
    needsSpecialist(data),
    now,
  );
  await store.audit(now, data.owner.name, `Booked care (${ref}), ${PLANS.find((p) => p.id === data.plan)!.name} plan`);
  return ref;
}

const lastName = (name: string) => name.trim().split(/\s+/).at(-1) ?? name;

/** A new family's profile from the booking. Service contacts (desk, care lead, caller) come from an existing family. */
export async function profileFromBooking(store: Store, d: BookingData): Promise<FamilyProfile> {
  const first = await store.one<{ id: string }>("SELECT id FROM families ORDER BY n LIMIT 1");
  const service = first ? (await store.profile(first.id)).people : null;
  const staff = (role: string) => ({ name: "", role, since: "", checks: "", phone: service?.desk.phone ?? "" });
  const elder = (id: ElderId, p: ParentDetails) => ({
    id,
    call: p.call,
    name: p.name,
    banglaName: "",
    age: p.age,
    techLevel: p.techLevel as 1 | 2 | 3 | 4 | 5,
    conditions: [...p.conditions, ...p.otherConditions.split(/[,;\n]/).map((c) => c.trim())].filter(Boolean),
    allergies: p.allergies
      .split(/[,;\n]/)
      .map((a) => a.trim())
      .filter((a) => a && !/^(none|no|nil|n\/a)$/i.test(a)),
    medicines: [],
    instructions: [p.careNeeds].filter(Boolean),
    nextCompanionCall: "",
    phone: p.phone,
    mobility: p.mobility,
    memory: p.memory,
    assistance: p.assistance,
  });
  return {
    family: { name: `${lastName(d.owner.name)} family`, owner: d.owner.name, city: d.owner.city, home: `${d.home}, ${d.area}, Dhaka` },
    people: {
      manager: staff("Care manager"),
      backup: staff("Backup care manager"),
      caller: service?.caller ?? staff("Companion caller"),
      lead: service?.lead ?? staff("Care lead (nurse)"),
      desk: service?.desk ?? { name: "Shongeachi desk", phone: "" },
      neighbour: { name: "", phone: "", where: "", agreed: "" },
      daughter: { name: d.owner.name, where: `${d.owner.relation}, in ${d.owner.city}`, phone: d.owner.phone },
      son: { name: "", phone: "", where: "" },
    },
    elders: { amma: elder("amma", d.amma), abba: elder("abba", d.abba) },
    emergency: {
      hospital: "",
      hospitalRoute: "",
      ambulance: "",
      keyHolder: "",
      decision: d.decisionMaker || d.owner.name,
      payer: d.owner.name,
      confirmed: "",
      reviewBy: "",
    },
    visits: [],
    checkExceptions: {},
    checkTimes: [],
    landmark: d.landmark,
    service: { visitLength: d.visitLength, extraHours: d.extraHours, timeOfDay: d.timeOfDay, companionGender: d.companionGender, notes: d.notes },
  };
}

/** A family id from its name, unique. */
async function familyId(store: Store, name: string) {
  const slug =
    name
      .toLowerCase()
      .replace(/ family$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 30) || "family";
  return (await store.one("SELECT 1 FROM families WHERE id = ?", slug)) ? `${slug}-${crypto.randomUUID().slice(0, 4)}` : slug;
}

/**
 * Whether this companion may become the main companion of one more family: the 10-parent limit,
 * and a specialised companion for parents who need one. Throws the reason if not.
 */
export async function checkCapacity(store: Store, carerId: string, opts: { specialised?: boolean; family?: string } = {}) {
  const carer = await store.one<{ name: string; profile: string; created_at: Date }>(
    "SELECT name, profile, created_at FROM users WHERE id = ? AND role = 'carer' AND NOT disabled",
    carerId,
  );
  if (!carer) throw new Failure(404, "We can't find that care manager.");
  const { n } = (await store.one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM carer_assignments WHERE user_id = ? AND main AND family_id <> ?",
    carerId,
    opts.family ?? "",
  ))!;
  if ((n + 1) * ELDERS_PER_FAMILY > MAX_ELDERS)
    throw new Failure(
      409,
      `${carer.name} already looks after ${n * ELDERS_PER_FAMILY} parents. The limit is ${MAX_ELDERS}: choose someone else as main care manager.`,
    );
  if (opts.specialised && !isSpecialised(companionProfile(carer.profile, new Date(carer.created_at).toISOString().slice(0, 10))))
    throw new Failure(
      409,
      `These parents need a specialised companion. ${carer.name} is not one yet: choose a Senior Companion or someone trained in nursing, dementia or bedridden care.`,
    );
  return carer;
}

async function bookingOf(store: Store, id: unknown) {
  const row = await store.one<Row>("SELECT * FROM bookings WHERE id = ?", text(id, 60));
  if (!row) throw new Failure(404, "We can't find that booking.");
  if (row.status !== "requested") throw new Failure(409, "This booking has already been decided.");
  return { ...toBooking(row), userId: row.user_id };
}

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const BOOKING_ACTIONS: Record<string, OfficeAction> = {
  /** Makes the family from the booking, with its main companion and first visit. */
  "booking.confirm": {
    roles: ["admin"],
    async run({ store, user, now, notify, site }, input) {
      const b = await bookingOf(store, input.id);
      const visit = text(input.visit, 16, "Choose the day and time of the first visit.");
      if (!TIME.test(visit) || visit.slice(0, 10) <= now.slice(0, 10)) throw new Failure(400, "Choose a first visit from tomorrow.");
      const main = await checkCapacity(store, text(input.carer, 60, "Choose the main care manager."), { specialised: b.specialised });
      const mainId = text(input.carer, 60);
      const backupId = text(input.backup, 60);
      if (backupId && backupId === mainId) throw new Failure(400, "The backup must be someone else.");
      const profile = await profileFromBooking(store, b.data);
      profile.visits = [
        {
          id: `v-${visit.slice(0, 10)}`,
          date: visit.slice(0, 10),
          time: visit.slice(11),
          carer: main.name,
          status: "scheduled",
          note: "First visit: getting to know your parents, recording their consent, a home safety check and their emergency card.",
        },
      ];
      const id = await familyId(store, profile.family.name);
      await store.createFamily(id, profile, { plan: b.data.plan, cycle: b.data.cycle });
      await store.run("INSERT INTO family_members (family_id, user_id) VALUES (?,?)", id, b.userId);
      await store.assignCarer(id, mainId, true, now.slice(0, 10));
      if (backupId) {
        const backup = await store.one<{ id: string }>("SELECT id FROM users WHERE id = ? AND role = 'carer' AND NOT disabled", backupId);
        if (!backup) throw new Failure(404, "We can't find that backup care manager.");
        await store.assignCarer(id, backupId, false, now.slice(0, 10));
      }
      const note = text(input.note, 500);
      await store.run(
        "UPDATE bookings SET status = 'confirmed', family_id = ?, decided_at = ?, decided_by = ?, visit = ?, carer = ?, note = ? WHERE id = ?",
        id,
        now,
        user.name,
        visit,
        main.name,
        note,
        b.id,
      );
      await store.audit(
        now,
        user.name,
        `Confirmed ${b.ref}: the ${profile.family.name}, ${main.name} as care manager, first visit ${visit.replace("T", " ")}`,
        id,
      );
      notify?.(
        b.data.owner.email,
        "Your Shongeachi booking is confirmed",
        `Your care manager is ${main.name}. The first visit is on ${visit.replace("T", " at ")} (Dhaka time).${note ? `\n\n${note}` : ""}\n\nSign in to see your family's page: ${site ?? ""}/#/signin`,
      );
    },
  },
  "booking.decline": {
    roles: ["admin"],
    async run({ store, user, now, notify }, input) {
      const b = await bookingOf(store, input.id);
      const reason = text(input.reason, 500, "Write the reason. It is sent to the family.");
      await store.run("UPDATE bookings SET status = 'declined', decided_at = ?, decided_by = ?, note = ? WHERE id = ?", now, user.name, reason, b.id);
      await store.audit(now, user.name, `Declined ${b.ref}`);
      notify?.(
        b.data.owner.email,
        "Your Shongeachi booking",
        `We are sorry: we can't take your booking ${b.ref}.\n\n${reason}\n\nCall the desk if you would like to talk about it.`,
      );
    },
  },
};
