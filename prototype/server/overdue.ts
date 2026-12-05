/*
  FR-14: a care item past its due date that is not done is marked overdue automatically. The
  item's history says so, the family sees it under "Needs you", and the family's owner and
  members are emailed. It runs at most every 10 minutes, on the next request.
*/
import type { CareItem } from "../src/data/types.ts";
import type { Store } from "./db.ts";
import { itemById } from "./state.ts";

const LATE: CareItem["state"][] = ["approved", "paid", "arranged"];

export async function markOverdue(store: Store, now: string, notify: (to: string, subject: string, body: string) => void = () => {}) {
  const rows = await store.all<{ family_id: string; id: string }>(
    `SELECT family_id, id FROM care_items WHERE state IN (${LATE.map(() => "?").join(",")}) AND due < ?`,
    ...LATE,
    now.slice(0, 10),
  );
  const marked: { family: string; item: CareItem }[] = [];
  for (const { family_id: family, id } of rows)
    await store.transaction(async () => {
      const item = await itemById(store, family, id);
      // Someone may have moved it on since the list was read.
      if (!item || !LATE.includes(item.state) || item.due >= now.slice(0, 10)) return;
      await store.saveItem(family, { ...item, state: "overdue" });
      await store.addHistory(family, id, now, "Shongeachi", `Marked overdue and told ${item.owner} and the family.`);
      await store.audit(now, "Shongeachi", `${item.title}: marked overdue`, family);
      marked.push({ family, item });
    });
  for (const { family, item } of marked) {
    const people = await store.all<{ contact: string }>(
      "SELECT u.contact FROM family_members m JOIN users u ON u.id = m.user_id WHERE m.family_id = ? AND u.role IN ('owner', 'member') AND NOT u.disabled",
      family,
    );
    for (const p of people)
      notify(
        p.contact,
        `Overdue: ${item.title}`,
        `${item.title} was due on ${item.due} and is not done yet. ${item.owner} has been told and will give you a new date.\n\nSee it under "Needs you" when you sign in.`,
      );
  }
  return marked.length;
}
