/*
  Sample data for one fictional family. Every name, number, price quote and
  medical detail here is invented for the prototype.
*/
import type { CareItem, Elder, ElderId, FamilyProfile, LedgerLine, Receipt, Visit } from "./types.ts";

/*
  Today in Dhaka. The demo always shows Friday 4 December 2026; a live server sends the real date
  with every answer, and setToday() updates it (modules that import TODAY see the new value).
*/
export let TODAY = "2026-12-04";
export const setToday = (date: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) TODAY = date;
};

const rahmanFamily = { name: "Rahman family", owner: "Nadia Rahman", city: "Toronto", home: "House 12, Road 3, Mohammadpur, Dhaka (sample address)" };

const rahmanPeople = {
  manager: {
    name: "Rumana Akter",
    role: "Care manager",
    since: "With your family since October",
    checks: "ID and two references checked. Police verification received.",
    phone: "+880 1X00 000 101",
  },
  backup: {
    name: "Shahana Parvin",
    role: "Backup care manager",
    since: "Covers when Rumana is away",
    checks: "ID and two references checked. Has visited your parents twice.",
    phone: "+880 1X00 000 102",
  },
  caller: { name: "Farida Yasmin", role: "Companion caller", since: "Calls every Thursday", checks: "ID and references checked.", phone: "+880 1X00 000 103" },
  lead: { name: "Nasrin Sultana", role: "Care lead (nurse)", since: "Reviews concerns and medicine lists", checks: "", phone: "+880 1X00 000 104" },
  desk: { name: "Shongeachi desk", phone: "+880 1X00 000 100" },
  neighbour: { name: "Selina Haque", where: "Flat 3B, same building", phone: "+880 1X00 000 205", agreed: "2026-10-02" },
  daughter: { name: "Nadia Rahman", where: "Daughter, Toronto", phone: "+1 416 555 0142" },
  son: { name: "Tanvir Rahman", where: "Son, Dubai", phone: "+971 5X 000 0310" },
};

const rahmanElders: Record<ElderId, Elder> = {
  amma: {
    id: "amma",
    call: "Amma",
    name: "Rokeya Rahman",
    banglaName: "রোকেয়া রহমান",
    age: 70,
    techLevel: 2,
    conditions: ["High blood pressure", "Type 2 diabetes", "Knee osteoarthritis"],
    allergies: ["Penicillin"],
    medicines: [
      { name: "Amlodipine 5 mg", dose: "1 tablet", timing: "Morning", source: "Prescription, 28 Nov", confirmedBy: "Nasrin Sultana" },
      { name: "Metformin 500 mg", dose: "1 tablet", timing: "Morning and night, after food", source: "Prescription, 28 Nov", confirmedBy: "Nasrin Sultana" },
      { name: "Atorvastatin 10 mg", dose: "1 tablet", timing: "Night", source: "Prescription, 28 Nov", confirmedBy: "Nasrin Sultana" },
      { name: "Calcium with vitamin D", dose: "1 tablet", timing: "After lunch", source: "Prescription, 14 Oct", confirmedBy: "Nasrin Sultana" },
    ],
    instructions: ["Don't rush her", "She likes to offer tea before anything else", "Ring the bell once; she is slow on the knee"],
    nextCompanionCall: "Thursday 10 Dec",
  },
  abba: {
    id: "abba",
    call: "Abba",
    name: "Anisur Rahman",
    banglaName: "আনিসুর রহমান",
    age: 76,
    techLevel: 1,
    conditions: ["Ischaemic heart disease", "Hearing loss, both ears"],
    allergies: [],
    medicines: [
      { name: "Aspirin 75 mg", dose: "1 tablet", timing: "After lunch", source: "Prescription, 14 Oct", confirmedBy: "Nasrin Sultana" },
      { name: "Bisoprolol 2.5 mg", dose: "1 tablet", timing: "Morning", source: "Prescription, 14 Oct", confirmedBy: "Nasrin Sultana" },
    ],
    instructions: ["Speak towards his left ear", "Ask about the newspaper before asking about health"],
    nextCompanionCall: "Thursday 10 Dec",
  },
};

const rahmanEmergency = {
  hospital: "Lakeview General Hospital (sample), Mirpur Road",
  hospitalRoute: "About 12 minutes by car. Use the Road 3 gate; the lane behind is too narrow.",
  ambulance: "Partner ambulance service (sample), +880 1X00 000 900",
  keyHolder: "Selina Haque, Flat 3B",
  decision: "Nadia Rahman, by phone. Local stand-in: Shirin Karim (aunt)",
  payer: "Shirin Karim pays the admission deposit; Nadia repays",
  confirmed: "2026-11-28",
  reviewBy: "2027-02-26",
};

const receipts: Record<string, Receipt> = {
  hearing: {
    vendor: "Sound Care Hearing Centre (sample)",
    number: "SC-4471",
    at: "2026-11-24",
    lines: [{ label: "Hearing aid batteries, size 312, pack of 30", amount: 900 }],
  },
  geyser: {
    vendor: "Karim Electric Works (sample)",
    number: "KE-208",
    at: "2026-12-01",
    lines: [
      { label: "Heating element, geyser 30 L", amount: 1250 },
      { label: "Labour", amount: 600 },
    ],
  },
  medicinesNov: {
    vendor: "Shapla Pharmacy (sample)",
    number: "SP-11093",
    at: "2026-11-06",
    lines: [
      { label: "Amlodipine 5 mg, 30", amount: 180 },
      { label: "Metformin 500 mg, 60", amount: 270 },
      { label: "Atorvastatin 10 mg, 30", amount: 360 },
      { label: "Calcium with vitamin D, 30", amount: 330 },
      { label: "Blood sugar strips, 50", amount: 1450 },
    ],
  },
};

export const ITEMS: CareItem[] = [
  {
    id: "meds-dec",
    elder: "amma",
    kind: "medicine",
    title: "December medicines for Amma",
    detail: "Four regular medicines and blood sugar strips for one month, delivered home by the partner pharmacy.",
    state: "proposed",
    due: "2026-12-06",
    owner: "Rumana Akter",
    source: "Prescription of 28 Nov, confirmed by Nasrin Sultana",
    vendorCost: 2590,
    fee: 0,
    feeNote: "Refill coordination is part of Pashe",
    hours: 0,
    elderNote: "Rumana told Amma on Wednesday. She agrees.",
    repeats: "Every month",
    history: [{ at: "2026-12-02T12:40", who: "Rumana Akter", what: "Sent the pharmacy quote. About 5 days of tablets left." }],
  },
  {
    id: "grab-bar",
    elder: "amma",
    kind: "home",
    title: "Grab bar in the bathroom",
    detail: "One steel grab bar beside the toilet and an anti-slip mat, fitted and checked.",
    state: "proposed",
    due: "2026-12-12",
    owner: "Rumana Akter",
    source: "Home visit, 2 Dec",
    vendorCost: 3200,
    fee: 0,
    feeNote: "Supervising the fitting uses 1 of your flexible hours",
    hours: 1,
    elderNote: "Amma said yes, as long as it is not fitted on a Friday.",
    history: [{ at: "2026-12-02T15:05", who: "Rumana Akter", what: "Proposed after finding the bathroom floor slippery." }],
  },
  {
    id: "hba1c",
    elder: "amma",
    kind: "test",
    title: "HbA1c blood test",
    detail: "Three-month sugar test the doctor asked for, with the sample collected at home.",
    state: "overdue",
    due: "2026-11-30",
    owner: "Rumana Akter",
    source: "Doctor's instruction, 20 Oct",
    vendorCost: 1100,
    fee: 0,
    feeNote: "Home collection needs no extra hours",
    hours: 0,
    elderNote: "Amma put it off twice because she did not want to fast.",
    history: [
      { at: "2026-10-22T10:00", who: "Nadia Rahman", what: "Approved." },
      { at: "2026-11-12T11:30", who: "Rumana Akter", what: "Amma asked to wait until after her cough." },
      { at: "2026-12-01T09:00", who: "Shongeachi", what: "Marked overdue and told Rumana and the family." },
      { at: "2026-12-02T14:55", who: "Rumana Akter", what: "Agreed with Amma on home collection. Booking the lab today at 2 pm Friday." },
    ],
  },
  {
    id: "eye",
    elder: "abba",
    kind: "appointment",
    title: "Eye check-up for Abba",
    detail: "Yearly eye examination. Rumana takes him and brings him home.",
    state: "arranged",
    due: "2026-12-10",
    owner: "Rumana Akter",
    source: "Asked for by Tanvir, 21 Nov",
    vendorCost: 800,
    fee: 0,
    feeNote: "About 2.5 flexible hours, counted after the visit",
    hours: 0,
    elderNote: "Abba agreed. Wants the morning slot.",
    history: [
      { at: "2026-11-21T08:10", who: "Tanvir Rahman", what: "Asked for an eye check-up." },
      { at: "2026-11-28T13:20", who: "Rumana Akter", what: "Booked Thursday 10 Dec, 10:30 am." },
    ],
  },
  {
    id: "geyser",
    elder: "amma",
    kind: "repair",
    title: "Hot water geyser repair",
    detail: "No hot water in the bathroom. Electrician replaced the heating element.",
    state: "done",
    due: "2026-12-02",
    owner: "Rumana Akter",
    source: "Amma called the desk, 29 Nov",
    vendorCost: 1850,
    fee: 0,
    feeNote: "Supervising the electrician used 1.5 flexible hours",
    hours: 1.5,
    elderNote: "Amma confirmed there is hot water again.",
    receipt: receipts.geyser,
    proof: "Receipt and Rumana's note. Water tested hot on 2 Dec.",
    history: [
      { at: "2026-11-29T17:10", who: "Desk", what: "Opened from Amma's phone call." },
      { at: "2026-11-29T17:40", who: "Shongeachi", what: "Quote of ৳1,850 was within your limit, so no approval was needed." },
      { at: "2026-12-01T16:30", who: "Rumana Akter", what: "Repair finished. Receipt attached." },
    ],
  },
  {
    id: "batteries",
    elder: "abba",
    kind: "errand",
    title: "Hearing aid batteries",
    detail: "A three-month pack, bought and put in the drawer by his chair.",
    state: "verified",
    due: "2026-11-25",
    owner: "Rumana Akter",
    source: "Home visit, 18 Nov",
    vendorCost: 900,
    fee: 0,
    feeNote: "Bought on the way to a scheduled visit",
    hours: 0,
    elderNote: "Abba asked for these himself.",
    receipt: receipts.hearing,
    proof: "Receipt. Checked by Tanvir on 26 Nov.",
    history: [
      { at: "2026-11-24T12:00", who: "Rumana Akter", what: "Bought and delivered." },
      { at: "2026-11-26T09:15", who: "Tanvir Rahman", what: "Checked on a call with Abba." },
    ],
  },
  {
    id: "physio",
    elder: "amma",
    kind: "appointment",
    title: "Physiotherapy at home for the knee",
    detail: "Weekly sessions with a partner physiotherapist.",
    state: "refused",
    refusedBy: "Amma",
    due: "2026-11-20",
    owner: "Rumana Akter",
    source: "Doctor's suggestion, 20 Oct",
    vendorCost: 6000,
    fee: 0,
    feeNote: "",
    hours: 0,
    elderNote: "Amma said no for now. She wants to try morning walks first. We will ask again in January.",
    history: [{ at: "2026-11-18T15:30", who: "Rokeya Rahman, told to Rumana", what: "Refused." }],
  },
];

export const LEDGER: LedgerLine[] = [
  { id: "l1", date: "2026-12-01", what: "Geyser repair", elder: "amma", vendorCost: 1850, fee: 0, approvedBy: "Within limit", receipt: receipts.geyser },
  {
    id: "l2",
    date: "2026-11-24",
    what: "Hearing aid batteries",
    elder: "abba",
    vendorCost: 900,
    fee: 0,
    approvedBy: "Within limit",
    receipt: receipts.hearing,
  },
  {
    id: "l3",
    date: "2026-11-18",
    what: "CNG fare, pension office",
    elder: "abba",
    vendorCost: 260,
    fee: 0,
    approvedBy: "Within limit",
    noReceipt: "Drivers do not give receipts. Fare noted at the time.",
  },
  {
    id: "l4",
    date: "2026-11-06",
    what: "November medicines",
    elder: "amma",
    vendorCost: 2590,
    fee: 0,
    approvedBy: "Nadia Rahman",
    receipt: receipts.medicinesNov,
  },
];

const rahmanVisits: Visit[] = [
  { id: "v-dec16", date: "2026-12-16", time: "11:00", carer: "Rumana Akter", status: "scheduled" },
  { id: "v-dec09", date: "2026-12-09", time: "11:00", carer: "Rumana Akter", status: "scheduled" },
  { id: "v-dec04", date: "2026-12-04", time: "14:00", carer: "Rumana Akter", status: "scheduled" },
  {
    id: "v-dec02",
    date: "2026-12-02",
    time: "11:00",
    carer: "Rumana Akter",
    status: "done",
    minutes: 75,
    sentAt: "2026-12-02T15:10",
    summary: "Both well. Two missed evening tablets and a slippery bathroom floor.",
    checklist: [
      { area: "Food", rating: "fine", note: "Rice, fish and spinach for lunch. Eating as usual." },
      { area: "Medicine", rating: "watch", note: "Amma's pill box showed two missed night Metformin, Sunday and Monday." },
      { area: "Movement", rating: "watch", note: "Knee hurts on the stairs. She used the rail and rested once." },
      { area: "Mood", rating: "fine", note: "Cheerful. Talked about Nadia's school days for twenty minutes." },
      { area: "Home safety", rating: "concern", note: "Bathroom floor is slippery with nothing to hold." },
      { area: "Money worries", rating: "private", note: "" },
      { area: "Anything else", rating: "fine", note: "Abba finished the book Tanvir sent." },
    ],
    words: {
      who: "Rumana Akter",
      text: "She insisted on making tea before we started, so we sat for a while. She asked twice whether you are coming in March. Abba is hearing better since the new batteries.",
    },
    voice: {
      from: "Amma, recorded with her permission",
      seconds: 34,
      text: "I am fine, don't worry about me. Eat on time. The neighbour's daughter is getting married, I will tell you everything on Friday.",
      bangla: "আমি ভালো আছি, আমার জন্য চিন্তা করো না। সময়মতো খেও। পাশের বাসার মেয়েটার বিয়ে, শুক্রবার সব বলব।",
    },
    photo: "Amma's pill box on Wednesday morning",
    linked: ["grab-bar", "hba1c", "meds-dec"],
  },
  {
    id: "v-nov25",
    date: "2026-11-25",
    time: "11:00",
    carer: "Rumana Akter",
    status: "done",
    minutes: 60,
    sentAt: "2026-11-25T14:20",
    summary: "A quiet week. Nothing changed since 19 Nov.",
    checklist: [
      { area: "Food", rating: "fine", note: "Eating as usual." },
      { area: "Medicine", rating: "fine", note: "Pill box complete." },
      { area: "Movement", rating: "fine", note: "Walked to the gate and back." },
      { area: "Mood", rating: "fine", note: "Rested and chatty." },
      { area: "Home safety", rating: "fine", note: "No new problems." },
      { area: "Money worries", rating: "fine", note: "None mentioned." },
      { area: "Anything else", rating: "fine", note: "Nothing to add." },
    ],
    words: { who: "Rumana Akter", text: "A calm hour. We sorted old photographs on the veranda and she named everyone in them." },
  },
  {
    id: "v-nov19",
    date: "2026-11-19",
    time: "16:00",
    carer: "Shahana Parvin",
    status: "done",
    minutes: 65,
    sentAt: "2026-11-19T19:00",
    summary: "Make-up visit for the one we missed on 18 Nov.",
    note: "Rescheduled within a day. One visit credited to your December invoice.",
    checklist: [
      { area: "Food", rating: "fine", note: "Eating as usual." },
      { area: "Medicine", rating: "fine", note: "Pill box complete." },
      { area: "Movement", rating: "watch", note: "Knee a little stiff." },
      { area: "Mood", rating: "fine", note: "Pleased to meet Shahana again." },
      { area: "Home safety", rating: "fine", note: "No new problems." },
      { area: "Money worries", rating: "fine", note: "None mentioned." },
      { area: "Anything else", rating: "fine", note: "Abba asked for hearing aid batteries." },
    ],
  },
  {
    id: "v-nov18",
    date: "2026-11-18",
    time: "11:00",
    carer: "Rumana Akter",
    status: "missed",
    note: "We missed this visit: Rumana was unwell and cover was arranged too late. Our mistake.",
  },
];

/** Morning check history for Amma. Days not listed were received on time. */
const rahmanCheckExceptions: Record<string, { state: "missed" | "skipped" | "unknown"; note: string }> = {
  "2026-11-09": { state: "missed", note: "She forgot. Neighbour looked in at 9:50; all well." },
  "2026-11-11": { state: "unknown", note: "Our phone service was down. We told you, and raised no alarm." },
  "2026-11-20": { state: "skipped", note: "Pause you set: visiting her sister." },
  "2026-11-21": { state: "skipped", note: "Pause you set: visiting her sister." },
  "2026-11-22": { state: "skipped", note: "Pause you set: visiting her sister." },
};

const rahmanCheckTimes = ["7:48", "7:55", "8:04", "7:39", "7:52", "8:11", "7:44"];

/** The sample Rahman family. The public website shows it, and it is seeded into demo databases. */
export const RAHMAN: FamilyProfile = {
  family: rahmanFamily,
  people: rahmanPeople,
  elders: rahmanElders,
  emergency: rahmanEmergency,
  visits: rahmanVisits,
  checkExceptions: rahmanCheckExceptions,
  checkTimes: rahmanCheckTimes,
};

/*
  The family on screen. The server sends the signed-in person's family with every answer and
  applyProfile() puts it here; modules that import these names see the new values (live bindings).
  Signed out, they hold the Rahman sample, which the public website uses.
*/
export let FAMILY = RAHMAN.family;
export let PEOPLE = RAHMAN.people;
export let ELDERS = RAHMAN.elders;
export let EMERGENCY = RAHMAN.emergency;
export let VISITS = RAHMAN.visits;
export let CHECK_EXCEPTIONS = RAHMAN.checkExceptions;
export let CHECK_TIMES = RAHMAN.checkTimes;

export function applyProfile(profile: FamilyProfile | null) {
  const p = profile ?? RAHMAN;
  FAMILY = p.family;
  PEOPLE = p.people;
  ELDERS = p.elders;
  EMERGENCY = p.emergency;
  VISITS = p.visits;
  CHECK_EXCEPTIONS = p.checkExceptions;
  CHECK_TIMES = p.checkTimes;
}
