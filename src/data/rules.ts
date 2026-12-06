/* Rules shared by the server (which enforces them) and the screens (which explain them). */
import type { CareItem, ItemState } from "./types.ts";

/** The care item states and the only changes allowed between them (SRS 6.5). */
export const TRANSITIONS: Record<ItemState, ItemState[]> = {
  proposed: ["approved", "refused"],
  approved: ["paid", "arranged", "overdue"],
  paid: ["arranged", "overdue"],
  arranged: ["done", "overdue"],
  done: ["verified"],
  overdue: ["arranged", "cancelled"],
  verified: [],
  refused: [],
  cancelled: [],
};

/** The drug itself, ignoring strength and form, to spot a line that is already on the list. */
export const drugKey = (name: string) => name.trim().toLowerCase().split(/[\s,(]+/)[0];

/*
  A narrow safety net, not a clinical check: it knows a few common penicillin names only.
  The nurse still checks every line against the paper.
*/
const PENICILLINS = /penicillin|amox|ampicillin|cloxacillin|piperacillin|moxacil|moxaclav|fimoxyl|tycil|augmentin/i;

export function allergyWarning(medicine: string, allergies: string[]) {
  return allergies.includes("Penicillin") && PENICILLINS.test(medicine) ? "Possible penicillin. A penicillin allergy is on record." : "";
}

export const needsApproval = (items: CareItem[]) => items.filter((i) => i.state === "proposed" && !i.awaitingQuote);
export const overdueItems = (items: CareItem[]) => items.filter((i) => i.state === "overdue");

export const ROLES = ["owner", "member", "viewer", "carer", "desk", "lead", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const FAMILY_ROLES: Role[] = ["owner", "member", "viewer"];
