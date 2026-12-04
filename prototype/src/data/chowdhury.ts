/*
  A second sample family, so one care manager can be shown serving several families. Seeded into
  demo databases only; the page never imports it. Every name, number and detail is invented.
*/
import type { CareItem, FamilyProfile, LedgerLine } from "./types.ts";

export const CHOWDHURY: FamilyProfile = {
  family: {
    name: "Chowdhury family",
    owner: "Farhan Chowdhury",
    city: "London",
    home: "Flat 5A, Road 27, Dhanmondi, Dhaka (sample address)",
  },
  people: {
    manager: { name: "Rumana Akter", role: "Care manager", since: "With your family since September", checks: "ID and two references checked. Police verification received.", phone: "+880 1X00 000 101" },
    backup: { name: "Shahana Parvin", role: "Backup care manager", since: "Covers when Rumana is away", checks: "ID and two references checked.", phone: "+880 1X00 000 102" },
    caller: { name: "Farida Yasmin", role: "Companion caller", since: "Calls every Monday", checks: "ID and references checked.", phone: "+880 1X00 000 103" },
    lead: { name: "Nasrin Sultana", role: "Care lead (nurse)", since: "Reviews concerns and medicine lists", checks: "", phone: "+880 1X00 000 104" },
    desk: { name: "Shongeachi desk", phone: "+880 1X00 000 100" },
    neighbour: { name: "Kamal Hossain", where: "Flat 5B, same building", phone: "+880 1X00 000 305" },
    daughter: { name: "Farhan Chowdhury", where: "Son, London", phone: "+44 20 7946 0321" },
    son: { name: "Mitu Chowdhury", where: "Daughter, Chattogram", phone: "+880 1X00 000 410" },
  },
  elders: {
    amma: {
      id: "amma",
      call: "Amma",
      name: "Hasina Chowdhury",
      banglaName: "হাসিনা চৌধুরী",
      age: 74,
      techLevel: 3,
      conditions: ["Type 2 diabetes", "Cataract, right eye"],
      allergies: ["Sulfa drugs"],
      medicines: [
        { name: "Metformin 500 mg", dose: "1 tablet", timing: "Morning and night, after food", source: "Prescription, 2 Nov", confirmedBy: "Nasrin Sultana" },
        { name: "Glimepiride 1 mg", dose: "1 tablet", timing: "Morning, before breakfast", source: "Prescription, 2 Nov", confirmedBy: "Nasrin Sultana" },
      ],
      instructions: ["She prefers visits after the Asr prayer", "Read letters aloud; small print is hard for her"],
      nextCompanionCall: "Monday 7 Dec",
    },
    abba: {
      id: "abba",
      call: "Abba",
      name: "Mahbub Chowdhury",
      banglaName: "মাহবুব চৌধুরী",
      age: 79,
      techLevel: 2,
      conditions: ["High blood pressure", "Early Parkinson's disease"],
      allergies: [],
      medicines: [
        { name: "Losartan 50 mg", dose: "1 tablet", timing: "Morning", source: "Prescription, 2 Nov", confirmedBy: "Nasrin Sultana" },
        { name: "Levodopa with carbidopa 100/25 mg", dose: "1 tablet", timing: "Three times a day", source: "Prescription, 2 Nov", confirmedBy: "Nasrin Sultana" },
      ],
      instructions: ["Walk beside him on the stairs", "He likes to talk about cricket"],
      nextCompanionCall: "Monday 7 Dec",
    },
  },
  emergency: {
    hospital: "Green Road Hospital (sample), Dhanmondi",
    hospitalRoute: "About 8 minutes by car along Satmasjid Road.",
    ambulance: "Partner ambulance service (sample), +880 1X00 000 900",
    keyHolder: "Kamal Hossain, Flat 5B",
    decision: "Farhan Chowdhury, by phone. Local stand-in: Mitu Chowdhury (daughter)",
    payer: "Mitu Chowdhury pays the admission deposit; Farhan repays",
    confirmed: "2026-11-10",
    reviewBy: "2027-02-08",
  },
  visits: [
    { id: "c-dec11", date: "2026-12-11", time: "16:30", carer: "Rumana Akter", status: "scheduled" },
    { id: "c-dec04", date: "2026-12-04", time: "08:30", carer: "Rumana Akter", status: "done", minutes: 50, sentAt: "2026-12-04T09:40", summary: "Both well. Amma's eye appointment is booked for next week." },
    { id: "c-nov27", date: "2026-11-27", time: "16:30", carer: "Rumana Akter", status: "done", minutes: 60, sentAt: "2026-11-27T18:00", summary: "A quiet week. Abba walked to the mosque and back with help." },
  ],
  checkExceptions: {
    "2026-11-15": { state: "missed", note: "She was at her daughter's. Mitu confirmed by phone at 9:40." },
  },
  checkTimes: ["8:10", "8:02", "8:15", "7:58", "8:20", "8:05", "8:12"],
};

export const CHOWDHURY_ITEMS: CareItem[] = [
  {
    id: "c-eye",
    elder: "amma",
    kind: "appointment",
    title: "Eye surgeon consultation for Amma",
    detail: "Cataract review at the eye hospital, with a companion for the day.",
    state: "proposed",
    due: "2026-12-10",
    owner: "Rumana Akter",
    source: "Visit on 4 Dec",
    vendorCost: 1500,
    fee: 300,
    feeNote: "Escort for the half day",
    hours: 3,
    elderNote: "She wants Mitu to come too if she can.",
    awaitingQuote: false,
    history: [{ at: "2026-12-04T09:40", who: "Rumana Akter", what: "Proposed after the visit." }],
  },
  {
    id: "c-rail",
    elder: "abba",
    kind: "home",
    title: "Stair rail for Abba",
    detail: "A second handrail on the stairs to the roof.",
    state: "arranged",
    due: "2026-12-08",
    owner: "Rumana Akter",
    source: "Your request",
    vendorCost: 1800,
    fee: 0,
    feeNote: "Covered by your plan",
    hours: 1,
    elderNote: "",
    awaitingQuote: false,
    history: [
      { at: "2026-11-28T10:00", who: "Farhan Chowdhury", what: "Asked for help." },
      { at: "2026-11-29T12:00", who: "Farhan Chowdhury", what: "Approved ৳1,800: vendor ৳1,800, our fee ৳0." },
      { at: "2026-12-01T15:00", who: "Rumana Akter", what: "Booked." },
    ],
  },
];

export const CHOWDHURY_LEDGER: LedgerLine[] = [
  { id: "c-l1", date: "2026-11-20", what: "November medicines", elder: "amma", vendorCost: 1640, fee: 0, approvedBy: "Within limit", noReceipt: "Receipt photo attached." },
];
