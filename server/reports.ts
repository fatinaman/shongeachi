/*
  FR-54: the family receives the approved visit report. The care manager's visit record waits for
  the care lead, who reads it, adds a line for the family and approves it. Only then does the
  family see it under Visits, with the checklist and the voice note. Notes the parents asked to
  keep private were never sent (the visit form leaves them out).
*/
import type { ChecklistRow, Rating, ReportToCheck, Visit } from "../src/data/types.ts";
import type { OfficeAction } from "./actions.ts";
import type { Store } from "./db.ts";
import { Failure, text } from "./http.ts";

const AREAS: Record<string, string> = {
  food: "Food",
  medicine: "Medicine",
  mobility: "Moving about",
  mood: "Mood",
  safety: "Home safety",
  money: "Money worries",
  other: "Anything else",
};

interface Row {
  n: number;
  id: string;
  family_id: string;
  family: string;
  saved_at: string;
  minutes: number;
  serious: boolean;
  answers: string;
  carer: string;
  approved_by: string;
  approved_at: string;
  summary: string;
  voice: string | null;
}

const COLUMNS = `r.n, r.id, r.family_id, f.name AS family, r.saved_at, r.minutes, r.serious, r.answers, r.carer, r.approved_by, r.approved_at, r.summary,
  (SELECT m.id FROM media m WHERE m.family_id = r.family_id AND m.kind = 'voice' AND m.ref = r.id LIMIT 1) AS voice`;

function checklist(answers: string): ChecklistRow[] {
  const parsed = JSON.parse(answers || "{}") as Record<string, { answer?: string; note?: string; private?: boolean }>;
  return Object.entries(AREAS)
    .filter(([key]) => parsed[key]?.answer)
    .map(([key, area]) => {
      const a = parsed[key];
      const rating: Rating = a.private ? "private" : a.answer === "watch" || a.answer === "concern" ? a.answer : "fine";
      return { area, rating, note: a.private ? "" : (a.note ?? "").slice(0, 400) };
    });
}

/** Approved reports, newest first, for the family's own people. */
export async function visitReports(store: Store, family: string): Promise<Visit[]> {
  const rows = await store.all<Row>(
    `SELECT ${COLUMNS} FROM visit_records r JOIN families f ON f.id = r.family_id WHERE r.family_id = ? AND r.approved_at <> '' ORDER BY r.saved_at DESC`,
    family,
  );
  return rows.map((r) => ({
    id: `r${r.n}`,
    date: r.saved_at.slice(0, 10),
    time: r.saved_at.slice(11, 16),
    carer: r.carer || "Your care manager",
    status: "done",
    minutes: r.minutes,
    sentAt: r.approved_at,
    summary: r.summary,
    checklist: checklist(r.answers),
    audio: r.voice ?? undefined,
  }));
}

/** Visit records waiting for the care lead, from every family. */
export async function reportsToCheck(store: Store): Promise<ReportToCheck[]> {
  const rows = await store.all<Row>(
    `SELECT ${COLUMNS} FROM visit_records r JOIN families f ON f.id = r.family_id WHERE r.approved_at = '' ORDER BY r.serious DESC, r.saved_at`,
  );
  return rows.map((r) => ({
    id: r.id,
    familyId: r.family_id,
    family: r.family,
    carer: r.carer,
    savedAt: r.saved_at,
    minutes: r.minutes,
    serious: r.serious,
    checklist: checklist(r.answers),
    audio: r.voice ?? undefined,
  }));
}

export const REPORT_ACTIONS: Record<string, OfficeAction> = {
  "report.approve": {
    roles: ["lead"],
    async run({ store, user, now }, input) {
      const id = typeof input.id === "string" ? input.id : "";
      const row = await store.one<{ family_id: string; approved_at: string; saved_at: string }>(
        "SELECT family_id, approved_at, saved_at FROM visit_records WHERE id = ?",
        id,
      );
      if (!row) throw new Failure(404, "That visit record could not be found.");
      if (row.approved_at) throw new Failure(409, "This report has already been sent to the family.");
      const summary = text(input.summary, 400, "Write a line for the family: how the visit went, in plain words.");
      await store.run("UPDATE visit_records SET approved_by = ?, approved_at = ?, summary = ? WHERE id = ?", user.name, now, summary, id);
      await store.audit(now, user.name, `Approved the visit report of ${row.saved_at.slice(0, 10)} and sent it to the family`, row.family_id);
    },
  },
};
