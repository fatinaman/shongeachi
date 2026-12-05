/*
  Office, administrator: a companion's record is the office's to keep. Companions ask for a new
  phone number from their profile; the office approves or declines it here. The administrator
  changes the rest (level, area, skills, availability, checks) in the record dialog.
*/
import { useState } from "react";
import { AREAS, AVAILABILITY, LEVELS, SKILLS, type CompanionLevel } from "../data/companions";
import type { CarerAdmin, StaffRequest } from "../data/types";
import { stamp } from "../lib/format";
import { useStore } from "../state/store";
import { Choice, Section, Text, Ticks } from "./forms";
import { Button, Dialog, Field, inputClass, PanelHeader, Status } from "./ui";

function Request({ r }: { r: StaffRequest }) {
  const { act, toast } = useStore();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (name: string, input: object, done: string) => {
    setBusy(true);
    if (await act(name, input)) toast(done);
    setBusy(false);
  };

  return (
    <li className="grid gap-2 px-4 py-3 sm:px-6 md:grid-cols-[minmax(0,1.3fr)_auto] md:items-start">
      <div className="text-sm">
        <p className="text-base font-semibold">{r.name}</p>
        <p>
          <span className="tnum text-mauve line-through">{r.was || "None"}</span> <span aria-hidden>→</span>{" "}
          <span className="tnum font-semibold">{r.phone}</span>
        </p>
        <p>
          <span className="text-mauve">Why: </span>
          <span>{r.reason}</span>
        </p>
        <p className="text-xs text-mauve">{`Asked ${stamp(r.at)}`}</p>
        {r.status !== "open" && (
          <p className="text-xs text-mauve">
            <span>{r.status === "approved" ? `Changed by ${r.decidedBy}` : `Not changed by ${r.decidedBy}: ${r.note}`}</span>
          </p>
        )}
      </div>
      {r.status === "open" ? (
        declining ? (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run("phone.decline", { id: r.id, note }, "Declined. The companion has been told why.");
            }}
          >
            <Field label="Why not">{(id) => <input id={id} className={`${inputClass} w-64`} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
            <Button type="submit" variant="secondary" disabled={busy || !note.trim()}>
              Decline
            </Button>
            <Button type="button" variant="quiet" onClick={() => setDeclining(false)}>
              Cancel
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => void run("phone.approve", { id: r.id }, "Number changed. Families now see the new one.")}>
              Change the number
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setDeclining(true)}>
              Decline
            </Button>
          </div>
        )
      ) : (
        <Status tone={r.status === "approved" ? "ok" : "off"}>{r.status === "approved" ? "Changed" : "Not changed"}</Status>
      )}
    </li>
  );
}

/** Phone number changes companions asked for. Shown only when there are any. */
export function PhoneRequests() {
  const { state } = useStore();
  const [showDecided, setShowDecided] = useState(false);
  const open = state.requests.filter((r) => r.status === "open");
  const decided = state.requests.filter((r) => r.status !== "open");
  if (!state.requests.length) return null;
  return (
    <>
      <PanelHeader
        title={`Phone numbers to change (${open.length})`}
        aside={
          decided.length > 0 && (
            <button type="button" className="text-sm font-semibold text-plum underline" onClick={() => setShowDecided((s) => !s)}>
              {showDecided ? "Hide decided" : `Show decided (${decided.length})`}
            </button>
          )
        }
      />
      {open.length === 0 && <p className="px-4 pb-4 text-sm sm:px-6">Nothing waiting.</p>}
      <ul className="divide-y divide-line border-t border-line">
        {[...open, ...(showDecided ? decided : [])].map((r) => (
          <Request key={r.id} r={r} />
        ))}
      </ul>
    </>
  );
}

/** The administrator changes what the office keeps about a companion. */
export function CompanionRecordDialog({ carer, onClose }: { carer: CarerAdmin; onClose: () => void }) {
  const { act, toast } = useStore();
  const p = carer.profile;
  const [level, setLevel] = useState<CompanionLevel>(p.level);
  const [phone, setPhone] = useState(p.phone);
  const [area, setArea] = useState(p.area ?? "");
  const [availability, setAvailability] = useState(p.availability ?? "");
  const [skills, setSkills] = useState(p.skills ?? []);
  const [checks, setChecks] = useState(p.checks);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const ok = await act("carer.update", { id: carer.id, level, phone, area, availability, skills, checks });
    setBusy(false);
    if (!ok) return;
    toast(`${carer.name}'s record is saved.`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={`${carer.name}'s record`}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Section title="Work">
          <Choice label="Level" value={level} onChange={(v) => setLevel(v as CompanionLevel)} options={LEVELS.map((l) => ({ value: l.id, label: l.label }))} />
          <Text label="Phone" value={phone} onChange={setPhone} inputMode="tel" />
          <Choice label="Area" value={area} onChange={setArea} options={[{ value: "", label: "Not set" }, ...AREAS.map((a) => a.name)]} />
          <Choice label="Availability" value={availability} onChange={setAvailability} options={[{ value: "", label: "Not set" }, ...AVAILABILITY]} />
          <Text label="Checked" hint="What was checked before they started, in words" value={checks} onChange={setChecks} wide />
          <Ticks label="Trained in" options={SKILLS} value={skills} onChange={setSkills} />
        </Section>
        <p className="text-xs text-mauve">Every change is written in the audit log. The companion can change only their name and username.</p>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>
            Save the record
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
