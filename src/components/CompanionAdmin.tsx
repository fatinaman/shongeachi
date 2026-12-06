/*
  Office, administrator: people applying to be companions, and the companions we have.
  An applicant becomes a companion only after the interview and every check (server/recruitment.ts).
*/
import { useEffect, useState, type ReactNode } from "react";
import { CHECKS, IDEAL_ELDERS, isSpecialised, LEVELS, MAX_ELDERS, suggestLevel, tenure, type Application, type CheckId } from "../data/companions";
import type { CarerAdmin } from "../data/types";
import { dayLong, dhakaStamp, stamp, time } from "../lib/format";
import { api, useStore } from "../state/store";
import { CompanionRecordDialog } from "./CompanionRecord";
import { Tick } from "./forms";
import { Button, cx, inputClass, PanelHeader } from "./ui";
import { Contact, Tel } from "./Tel";

const STATUS: Record<Application["status"], string> = {
  interview: "Interview booked",
  interviewed: "Interviewed",
  approved: "Approved",
  rejected: "Not approved",
};
const when = (at: string) => `${dayLong(at)}, ${time(dhakaStamp(at))}`;
const age = (dob: string, today: string) => Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - (today.slice(5) < dob.slice(5, 10) ? 1 : 0);

/** "Senior Companion" and "3 years with Shongeachi", as chips. */
export function CompanionTags({ carer, today }: { carer: Pick<CarerAdmin, "profile">; today: string }) {
  const { profile } = carer;
  return (
    <span className="flex flex-wrap gap-1.5">
      <span
        className={cx(
          "rounded-full px-2 text-xs font-semibold",
          profile.level === "senior" ? "bg-plum text-cream" : profile.level === "experienced" ? "bg-plum-tint text-plum" : "bg-sand-deep text-ink",
        )}
      >
        {LEVELS.find((l) => l.id === profile.level)?.label ?? "Novice"}
      </span>
      <span className="rounded-full border border-line-strong px-2 text-xs font-semibold text-mauve">{tenure(profile.joined, today)}</span>
      {isSpecialised(profile) && <span className="rounded-full bg-amber-tint px-2 text-xs font-semibold text-ink">Specialised care</span>}
    </span>
  );
}

/** Parents served as main companion against the limit: about 6 is right, 10 at most. */
export function Load({ elders }: { elders: number }) {
  const tone = elders >= MAX_ELDERS ? "bg-rose" : elders > IDEAL_ELDERS ? "bg-amber" : "bg-leaf";
  return (
    <span className="flex items-center gap-2 text-xs">
      <span className="relative h-2 w-24 overflow-hidden rounded-full bg-sand-deep" aria-hidden>
        <span className={cx("absolute inset-y-0 left-0", tone)} style={{ width: `${Math.min(100, (elders / MAX_ELDERS) * 100)}%` }} />
      </span>
      <span className="tnum font-semibold">
        {`${elders} of ${MAX_ELDERS} parents`}
        {elders >= MAX_ELDERS ? ". Full" : elders > IDEAL_ELDERS ? ". Above the usual 5 to 6" : ""}
      </span>
    </span>
  );
}

function Details({ a, today }: { a: Application; today: string }) {
  const d = a.data;
  const rows: [string, ReactNode][] = [
    ["National ID", d.nid],
    ["Date of birth", `${d.dob} (${age(d.dob, today)} years)`],
    ["Gender", d.gender],
    ["Phone", <Tel number={d.phone} />],
    ["Email", d.email],
    ["Address", `${d.address} (${d.area})`],
    ["Languages", d.languages.join(", ")],
    ["Education", d.education],
    ["Years of care work", String(d.priorYears)],
    ["Hours", d.availability],
    ["Skills", d.skills.join(", ") || "None ticked"],
    ["Emergency contact", <Contact c={d.emergencyContact} />],
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-mauve">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-3 text-sm">
        <div>
          <h5 className="font-semibold">Work and experience</h5>
          <p className="whitespace-pre-line">{d.background}</p>
        </div>
        {d.why && (
          <div>
            <h5 className="font-semibold">Why this work</h5>
            <p className="whitespace-pre-line">{d.why}</p>
          </div>
        )}
        <div>
          <h5 className="font-semibold">References</h5>
          <ul>
            {d.references.map((r) => (
              <li key={r.phone}>
                <Contact c={{ name: r.name, where: r.relation, phone: r.phone }} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Decide({ a, times }: { a: Application; times: string[] }) {
  const { act, toast } = useStore();
  const [checks, setChecks] = useState(a.checks);
  const [notes, setNotes] = useState(a.notes);
  const [level, setLevel] = useState<string>(suggestLevel(a.data.priorYears));
  const [moveTo, setMoveTo] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // Approval goes by the checks as saved on the server.
  const saved = CHECKS.every((c) => a.checks[c.id]);
  const run = async (name: string, input: object, done: string) => {
    setBusy(true);
    if (await act(name, { id: a.id, ...input })) toast(done);
    setBusy(false);
  };

  return (
    <div className="mt-4 grid gap-4 border-t border-line pt-4 md:grid-cols-2">
      <div>
        <h5 className="text-sm font-semibold">Checks before approval</h5>
        {CHECKS.map((c) => (
          <Tick key={c.id} label={c.label} checked={checks[c.id]} onChange={(on) => setChecks({ ...checks, [c.id as CheckId]: on })} />
        ))}
        <label className="mt-2 block text-sm font-semibold" htmlFor={`notes-${a.id}`}>
          Interview notes
        </label>
        <textarea id={`notes-${a.id}`} rows={3} className={`${inputClass} py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button
          className="mt-2"
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => void run("application.check", { checks, notes }, "Checks saved.")}
        >
          Save checks and notes
        </Button>
      </div>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-semibold" htmlFor={`level-${a.id}`}>
            Approve as
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <select id={`level-${a.id}`} className={`${inputClass} max-w-56`} value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={busy || !saved}
              onClick={() => void run("application.approve", { level }, "Approved. Their account is ready and they have been emailed.")}
            >
              Approve
            </Button>
          </div>
          {!saved && <p className="mt-1 text-xs text-mauve">Every check must be ticked and saved before approval.</p>}
        </div>
        {a.status === "interview" && times.length > 0 && (
          <div>
            <label className="block text-sm font-semibold" htmlFor={`move-${a.id}`}>
              Move the interview
            </label>
            <div className="mt-1 flex flex-wrap gap-2">
              <select id={`move-${a.id}`} className={`${inputClass} max-w-64`} value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                <option value="">Choose a new time</option>
                {times.map((t) => (
                  <option key={t} value={t}>
                    {when(t)}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || !moveTo}
                onClick={() => void run("application.reschedule", { interview: moveTo }, "Interview moved. The applicant has been emailed.")}
              >
                Move
              </Button>
            </div>
          </div>
        )}
        <div>
          <label className="block text-sm font-semibold" htmlFor={`reason-${a.id}`}>
            Not approving
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <input
              id={`reason-${a.id}`}
              className={`${inputClass} max-w-64`}
              placeholder="Reason, for the record"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={busy || !reason.trim()}
              onClick={() => void run("application.reject", { reason }, "Marked as not approved.")}
            >
              Don't approve
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Applications() {
  const { state, nowStamp } = useStore();
  const [times, setTimes] = useState<string[]>([]);
  const [showDecided, setShowDecided] = useState(false);
  const today = nowStamp.slice(0, 10);
  const waiting = state.applications.filter((a) => a.status === "interview" || a.status === "interviewed");
  const decided = state.applications.filter((a) => a.status === "approved" || a.status === "rejected");
  useEffect(() => {
    api<{ times: string[] }>("/apply/times").then(
      (answer) => setTimes(answer.times),
      () => {},
    );
  }, [state.applications.length]);

  const card = (a: Application) => (
    <li key={a.id} className="px-4 py-3 sm:px-6">
      <details>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
          <span>
            <span className="font-bold">{a.data.name}</span>{" "}
            <span className="text-sm text-mauve">{`${a.ref}, ${a.data.area}, ${a.data.priorYears} years of care work`}</span>
          </span>
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <span
              className={cx(
                "rounded-full px-2 text-xs font-semibold",
                a.status === "approved" ? "bg-leaf/20 text-ink" : a.status === "rejected" ? "bg-sand-deep text-mauve" : "bg-amber-tint text-ink",
              )}
            >
              {STATUS[a.status]}
            </span>
            {a.status === "interview" && <span>{when(a.interview)}</span>}
            {a.status !== "interview" && a.status !== "interviewed" && <span className="text-mauve">{`${stamp(a.decidedAt)}, ${a.decidedBy}`}</span>}
            {a.status === "interviewed" && <span className="text-mauve">{`${CHECKS.filter((c) => a.checks[c.id]).length} of ${CHECKS.length} checks`}</span>}
          </span>
        </summary>
        <div className="mt-3">
          <Details a={a} today={today} />
          {(a.status === "interview" || a.status === "interviewed") && <Decide a={a} times={times} />}
          {a.notes && a.status !== "interview" && a.status !== "interviewed" && <p className="mt-3 text-sm whitespace-pre-line">{a.notes}</p>}
        </div>
      </details>
    </li>
  );

  return (
    <>
      <PanelHeader title={`Applications (${waiting.length} waiting)`} aside={<span className="text-xs text-mauve">From the public page, #/apply</span>} />
      {waiting.length === 0 && <p className="px-4 pb-4 text-sm sm:px-6">Nobody is waiting.</p>}
      <ul className="divide-y divide-line border-t border-line">{waiting.map(card)}</ul>
      {decided.length > 0 && (
        <div className="border-t border-line px-4 py-3 sm:px-6">
          <Button size="sm" variant="quiet" onClick={() => setShowDecided(!showDecided)} aria-expanded={showDecided}>
            {showDecided ? "Hide decided applications" : `Show decided applications (${decided.length})`}
          </Button>
        </div>
      )}
      {showDecided && <ul className="divide-y divide-line border-t border-line">{decided.map(card)}</ul>}
    </>
  );
}

export function CompanionList() {
  const { state, nowStamp } = useStore();
  const today = nowStamp.slice(0, 10);
  const [editing, setEditing] = useState<CarerAdmin | null>(null);
  return (
    <>
      <PanelHeader title={`Companions (${state.carers.length})`} />
      <ul className="divide-y divide-line border-t border-line">
        {state.carers.map((c) => (
          <li key={c.id} className="grid gap-2 px-4 py-3 sm:px-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div>
              <p className="font-bold">{c.name}</p>
              <CompanionTags carer={c} today={today} />
              <p className="mt-1 text-sm text-mauve">
                <span>{[c.profile.area, c.contact].filter(Boolean).join(". ")}</span>
                {c.profile.phone && (
                  <>
                    . <Tel number={c.profile.phone} />
                  </>
                )}
              </p>
              <button
                type="button"
                className="mt-1 text-sm font-semibold text-plum underline"
                onClick={() => setEditing(c)}
                aria-label={`Edit ${c.name}'s record`}
              >
                Edit record
              </button>
            </div>
            <div className="space-y-1 text-sm">
              <Load elders={c.elders} />
              {c.families.length ? (
                <ul className="flex flex-wrap gap-x-3 gap-y-1">
                  {c.families.map((f) => (
                    <li key={f.id} className="flex items-center gap-1">
                      <span>{f.name}</span>
                      <span className={cx("rounded-full px-1.5 text-xs font-semibold", f.main ? "bg-plum-tint text-plum" : "bg-sand-deep text-mauve")}>
                        {f.main ? "Main" : "Backup"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No families yet.</p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {editing && <CompanionRecordDialog carer={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
