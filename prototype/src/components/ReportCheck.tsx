/*
  Office, care lead: visit records waiting before the family sees them (FR-54). The lead reads
  the checklist and listens to the voice note, writes a line for the family and approves it.
  A serious concern comes first; the desk has already been alerted when it was sent.
*/
import { useState } from "react";
import type { Rating, ReportToCheck } from "../data/types";
import { stamp } from "../lib/format";
import { useStore } from "../state/store";
import { Button, Field, inputClass, PanelHeader, Status, type Tone } from "./ui";

const RATING: Record<Rating, { tone: Tone; label: string }> = {
  fine: { tone: "ok", label: "Fine" },
  watch: { tone: "action", label: "Watching" },
  concern: { tone: "late", label: "Concern" },
  private: { tone: "private", label: "Kept private" },
};

function Report({ r }: { r: ReportToCheck }) {
  const { act, toast } = useStore();
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);

  const approve = async () => {
    setBusy(true);
    if (await act("report.approve", { id: r.id, summary })) toast(`Sent to the ${r.family}.`);
    setBusy(false);
  };

  return (
    <li className="space-y-3 px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-bold">{r.family}</p>
          <p className="text-sm text-mauve">
            <span>{r.carer || "Care manager"}</span>. <span>{stamp(r.savedAt)}</span>. <span>{`${r.minutes} minutes`}</span>
          </p>
        </div>
        {r.serious && <Status tone="late">Serious concern</Status>}
      </div>
      <dl className="divide-y divide-line rounded-control border border-line bg-white">
        {r.checklist.map((row) => (
          <div key={row.area} className="grid grid-cols-[8rem_minmax(0,1fr)_auto] items-start gap-3 px-3 py-2 text-sm">
            <dt className="font-semibold">{row.area}</dt>
            <dd>{row.rating === "private" ? "The parents asked to keep this private. It was not sent." : row.note}</dd>
            <dd>
              <Status tone={RATING[row.rating].tone}>{RATING[row.rating].label}</Status>
            </dd>
          </div>
        ))}
      </dl>
      {r.audio && <audio controls preload="none" src={`/api/media/${r.audio}`} className="w-full" aria-label={`Voice note: ${r.family}`} />}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void approve();
        }}
      >
        <Field label="A line for the family" hint="How the visit went, in plain words. The family reads this first.">
          {(id, hint) => (
            <textarea id={id} aria-describedby={hint} rows={2} className={`${inputClass} py-2`} value={summary} onChange={(e) => setSummary(e.target.value)} />
          )}
        </Field>
        <Button type="submit" disabled={busy || !summary.trim()}>
          Approve and send to the family
        </Button>
      </form>
    </li>
  );
}

export function ReportsToCheck() {
  const { state } = useStore();
  return (
    <>
      <PanelHeader title="Visit reports to approve" aside={<span className="text-xs text-mauve">The family sees a report only after you approve it</span>} />
      {state.reportsToCheck.length === 0 && (
        <p className="px-4 pb-5 text-sm sm:px-6">Nothing waiting. Reports appear here when a care manager sends a visit.</p>
      )}
      <ul className="divide-y divide-line border-t border-line">
        {state.reportsToCheck.map((r) => (
          <Report key={r.id} r={r} />
        ))}
      </ul>
    </>
  );
}
