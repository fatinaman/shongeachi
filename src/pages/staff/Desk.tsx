/* Desk console: one queue, most urgent first. Every step is recorded and closing needs an outcome. */
import { Phone, TriangleAlert, WifiOff } from "lucide-react";
import { Fragment, useState } from "react";
import { Button, cx, Field, inputClass, Note, Panel, PanelHeader, Status, type Tone } from "../../components/ui";
import { ELDERS, FAMILY, PEOPLE, TODAY } from "../../data/seed";
import { StaffShell } from "../../layouts/StaffShell";
import { atDhaka, time } from "../../lib/format";
import { useStore } from "../../state/store";
import { followUp } from "../family/morning";

interface Case {
  id: string;
  /** Which set of quick results and outcomes applies. */
  kind: "missed" | "serious" | "unknown";
  tone: Tone;
  tag: string;
  family: string;
  title: string;
  since: string;
}

const first = (name: string) => name.split(" ")[0];

/** Quick results for each kind of case, with the open family's neighbour. */
const quick = (kind: Case["kind"]) => {
  const neighbour = first(PEOPLE.neighbour.name);
  return {
    missed: [`${neighbour} answered. Going up now.`, `${neighbour} saw Amma. She is well.`, `${neighbour} is not answering.`],
    serious: ["Care lead acknowledged.", "Phoned the family."],
    unknown: ["Called the number back. No answer.", "Matched to a registered family."],
  }[kind];
};

const OUTCOMES: Record<Case["kind"], string[]> = {
  missed: ["Amma is well. She forgot to call.", "Amma is well. Her phone was not charged.", "Amma needed help. Family spoken to and plan followed."],
  serious: ["Care lead reviewed. Family told within the hour.", "Not serious after review. Family told."],
  unknown: ["Wrong number. Nothing to do.", "New number added after confirming by phone."],
};

export function Desk() {
  const { state, act, toast } = useStore();
  const down = state.check === "unknown";
  const fromVisit: Case[] = state.records
    .filter((r) => r.serious)
    .map((q) => ({
      id: `visit-${q.id}`,
      kind: "serious",
      tone: "late",
      tag: "Serious concern",
      family: FAMILY.name,
      title: `Visit note: ${first(PEOPLE.manager.name)} marked a serious concern`,
      since: q.savedAt.slice(11),
    }));

  const cases: Case[] = [
    ...fromVisit,
    ...(state.check === "missed"
      ? [
          {
            id: "missed",
            kind: "missed" as const,
            tone: "late" as Tone,
            tag: "Missed morning call",
            family: FAMILY.name,
            title: `No call from ${ELDERS.amma.name}`,
            since: "09:30",
          },
        ]
      : []),
    {
      id: "unknown",
      kind: "unknown",
      tone: "unknown",
      tag: "Unknown number",
      family: "Not matched",
      title: "A call came in from an unregistered number",
      since: "07:20",
    },
  ];

  const open = cases.filter((c) => !state.deskClosed[c.id]);
  const [picked, setPicked] = useState<string | null>(null);
  const current = cases.find((c) => c.id === picked) ?? open[0] ?? cases[0];
  const [note, setNote] = useState("");
  const [outcome, setOutcome] = useState("");
  const results = state.deskResults[current.id] ?? [];
  const closed = state.deskClosed[current.id];
  const at = (v: string) => time(atDhaka(TODAY, v));

  const record = (text: string) => act("desk.record", { caseId: current.id, text });

  return (
    <StaffShell
      who="Imran, desk"
      status={
        <span role="status" className={cx("flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold text-white", down ? "bg-rose" : "bg-leaf")}>
          {down ? <WifiOff aria-hidden className="size-4" /> : <Phone aria-hidden className="size-4" />}
          {down ? "Phone service down" : "Phone service working"}
        </span>
      }
    >
      <h1 tabIndex={-1} className="display mb-4 text-2xl">
        Alert queue
      </h1>

      {down && (
        <Note tone="late" className="mb-4">
          <p className="font-bold">No call events since {at("06:50")}.</p>
          <p>Today's morning checks are marked unknown. Families have been told. Do not escalate any of them as silence. Operations is on it.</p>
        </Note>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="Open" aside={<span className="tnum text-sm text-mauve">{open.length}</span>} />
          <ul className="divide-y divide-line border-t border-line">
            {cases.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={current.id === c.id}
                  onClick={() => {
                    setPicked(c.id);
                    setOutcome("");
                    setNote("");
                  }}
                  className={cx("block w-full px-4 py-3 text-left", current.id === c.id ? "bg-plum-tint" : "hover:bg-sand")}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <Status tone={state.deskClosed[c.id] ? "ok" : c.tone}>{state.deskClosed[c.id] ? "Closed" : c.tag}</Status>
                    <span className="tnum text-xs text-mauve">{at(c.since)}</span>
                  </span>
                  <span className="mt-1 block font-semibold">{c.title}</span>
                  <span className="block text-xs text-mauve">{c.family}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="min-w-0 space-y-4">
          <Panel className="p-4 sm:p-6">
            <h2 className="display text-xl">{current.title}</h2>
            <p className="text-sm text-mauve">{current.family}</p>

            {current.id === "missed" && (
              <>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="font-bold">{`${ELDERS.amma.name}, ${ELDERS.amma.age}`}</h3>
                    <p className="text-sm">
                      {ELDERS.amma.conditions.map((c, i) => (
                        <Fragment key={c}>
                          {i > 0 && ", "}
                          <span>{c}</span>
                        </Fragment>
                      ))}
                    </p>
                    <p className="flex items-center gap-1.5 text-sm font-bold text-rose">
                      <TriangleAlert aria-hidden className="size-4" /> Allergy: {ELDERS.amma.allergies.join(", ")}
                    </p>
                  </div>
                  <ul className="text-sm">
                    <li>Amma: sample basic phone</li>
                    <li>
                      {PEOPLE.neighbour.name} (key): {PEOPLE.neighbour.phone}
                    </li>
                    <li>
                      <span>{first(PEOPLE.daughter.name)}</span>: <span>{PEOPLE.daughter.phone}</span>
                    </li>
                    <li>
                      <span>{first(PEOPLE.son.name)}</span>: <span>{PEOPLE.son.phone}</span>
                    </li>
                  </ul>
                </div>
                <Note className="mt-4">
                  {`Say: "This is Imran from Shongeachi. We haven't had ${first(ELDERS.amma.name)} apa's morning call. Could you look in and call me back?" Don't guess what has happened.`}
                </Note>
              </>
            )}
            {current.id.startsWith("visit-") && (
              <p className="mt-3 text-sm">
                {`Raised by ${PEOPLE.manager.name} during today's visit. Needs the care lead's acknowledgement, and a call to ${first(PEOPLE.daughter.name)} (${PEOPLE.daughter.phone}) and ${first(PEOPLE.son.name)} within an hour.`}
              </p>
            )}
            {current.id === "unknown" && <p className="mt-3 text-sm">Logged for review. An unknown number never closes anyone's morning check.</p>}
          </Panel>

          <Panel>
            <PanelHeader title="Steps so far" />
            <ol className="divide-y divide-line border-t border-line">
              {(current.id === "missed" ? followUp() : []).map((s) => (
                <li key={s.key} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2 px-4 py-2 text-sm sm:px-6">
                  <span className="tnum text-mauve">{at(s.time)}</span>
                  <span>
                    {"staffWho" in s ? s.staffWho : s.who}. <span className="text-mauve">{s.result}</span>
                  </span>
                </li>
              ))}
              {results.map((r, i) => (
                <li key={`${r}-${i}`} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2 px-4 py-2 text-sm sm:px-6">
                  <span className="text-mauve">Just now</span>
                  <span className="font-semibold">{r}</span>
                </li>
              ))}
              {current.id !== "missed" && results.length === 0 && <li className="px-6 py-3 text-sm text-mauve">Nothing recorded yet.</li>}
            </ol>

            {closed ? (
              <p className="border-t border-line px-4 py-3 text-sm sm:px-6">
                <strong>Closed.</strong> {closed}
              </p>
            ) : (
              <div className="space-y-4 border-t border-line px-4 py-4 sm:px-6">
                <div>
                  <p className="mb-2 text-sm font-semibold">Record what happened</p>
                  <div className="flex flex-wrap gap-2">
                    {quick(current.kind).map((q) => (
                      <Button key={q} variant="secondary" size="sm" onClick={() => void record(q)}>
                        {q}
                      </Button>
                    ))}
                  </div>
                  <form
                    className="mt-2 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!note.trim()) return;
                      void record(note.trim()).then((ok) => ok && setNote(""));
                    }}
                  >
                    <input
                      aria-label="Other result"
                      placeholder="Something else"
                      className={inputClass}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <Button type="submit" variant="secondary" disabled={!note.trim()}>
                      Record
                    </Button>
                  </form>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <Field label="Close with an outcome" className="min-w-56 flex-1">
                    {(id) => (
                      <select id={id} className={inputClass} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                        <option value="">Choose what happened</option>
                        {OUTCOMES[current.kind].map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Button
                    disabled={!outcome}
                    onClick={() => {
                      setPicked(current.id);
                      void act("desk.close", { caseId: current.id, outcome }).then((ok) => {
                        if (!ok) return;
                        setOutcome("");
                        toast("Closed. Everyone who was contacted is told.");
                      });
                    }}
                  >
                    Close
                  </Button>
                </div>
              </div>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Call log this morning" />
            <ul className="divide-y divide-line border-t border-line text-sm">
              {[
                ["07:20", "Unregistered number", "In, rejected, logged for review"],
                ...(state.check === "received" ? [["07:52", ELDERS.amma.name, "Morning check received"]] : []),
                ...(state.check === "missed"
                  ? [
                      ["09:31", ELDERS.amma.name, "Reminder call, no answer"],
                      ["09:36", PEOPLE.neighbour.name, "Asked to look in"],
                    ]
                  : []),
              ].map(([t, who, what]) => (
                <li key={t + who} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-2 px-4 py-2 sm:grid-cols-[5rem_14rem_minmax(0,1fr)] sm:px-6">
                  <span className="tnum text-mauve">{at(t)}</span>
                  <span className="font-semibold">{who}</span>
                  <span className="max-sm:col-start-2">{what}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </StaffShell>
  );
}
