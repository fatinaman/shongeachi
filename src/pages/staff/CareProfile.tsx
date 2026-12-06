/*
  The care manager's own profile: what the office keeps about them, the families they serve, and
  their account. They change their name and username themselves; a new phone number they ask the
  office for. Everything else the office keeps (Fixes.md, companion profile).
*/
import { useState, type FormEvent } from "react";
import { AccountPanel } from "../../components/AccountPanel";
import { CompanionTags, Load } from "../../components/CompanionAdmin";
import { List, Pairs } from "../../components/FamilyDetails";
import { FormError } from "../../components/forms";
import { Button, Field, inputClass, Note, Panel, PanelHeader, Status } from "../../components/ui";
import { LEVELS } from "../../data/companions";
import { dayLong, stamp } from "../../lib/format";
import { useStore } from "../../state/store";

function PhoneRequest({ phone }: { phone: string }) {
  const { state, act, toast } = useStore();
  const [next, setNext] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = state.requests.find((r) => r.status === "open");
  const last = state.requests.find((r) => r.status !== "open");

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const ok = await act("phone.request", { phone: next, reason });
    setBusy(false);
    if (!ok) return setError("Not sent. Check the number and try again.");
    setNext("");
    setReason("");
    toast("Sent to the office.");
  };

  return (
    <Panel className="mb-4">
      <PanelHeader title="Phone number" />
      <div className="space-y-3 px-4 pb-5 sm:px-6">
        <p>
          <span className="tnum text-lg font-bold">{phone || "None on record"}</span>
        </p>
        <p className="text-sm text-mauve">Families and the desk call you on this number, so the office changes it for you.</p>
        {open ? (
          <Note tone="action">
            <span className="block font-semibold">
              <span>{`You asked for ${open.phone}`}</span> <Status tone="wait">Waiting for the office</Status>
            </span>
            <span className="block text-sm">{`Sent ${stamp(open.at)}`}</span>
          </Note>
        ) : (
          <>
            {last && (
              <p className="text-sm">
                {last.status === "approved" ? (
                  <span>{`The office changed your number on ${dayLong(last.decidedAt.slice(0, 10))}.`}</span>
                ) : (
                  <>
                    <span className="font-semibold">{`The office did not change your number to ${last.phone}:`}</span> <span>{last.note}</span>
                  </>
                )}
              </p>
            )}
            <form onSubmit={ask} className="grid gap-3 sm:grid-cols-2">
              <Field label="New phone number">
                {(id) => <input id={id} className={inputClass} inputMode="tel" autoComplete="tel" value={next} onChange={(e) => setNext(e.target.value)} />}
              </Field>
              <Field label="Why it is changing" hint="For example: a new SIM, or the old phone was lost.">
                {(id, d) => <input id={id} aria-describedby={d} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />}
              </Field>
              <div className="sm:col-span-2">
                <FormError text={error} />
                <Button type="submit" disabled={busy || !next.trim()} className="mt-1">
                  Ask the office to change it
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </Panel>
  );
}

export function CareProfile() {
  const { state, nowStamp } = useStore();
  const me = state.me;
  const today = nowStamp.slice(0, 10);
  const p = me?.profile;

  return (
    <>
      <h1 tabIndex={-1} className="display mb-3 text-2xl">
        Your profile
      </h1>
      {me && p && (
        <>
          <Panel className="mb-4">
            <div className="space-y-2 p-4 sm:p-6">
              <p className="display text-xl">{me.name}</p>
              <CompanionTags carer={me} today={today} />
              <p className="text-sm text-mauve">{LEVELS.find((l) => l.id === p.level)?.meaning}</p>
              <Load elders={me.elders} />
            </div>
          </Panel>

          <PhoneRequest phone={p.phone} />

          <Panel className="mb-4">
            <PanelHeader title="Your families" />
            {me.families.length ? (
              <ul className="divide-y divide-line border-t border-line">
                {me.families.map((f) => (
                  <li key={f.id} className="flex items-center justify-between px-4 py-2.5 text-sm sm:px-6">
                    <span className="font-semibold">{f.name}</span>
                    <span className="text-mauve">{f.main ? "Main care manager" : "Backup"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 pb-4 text-sm sm:px-6">No families yet. The office will call you.</p>
            )}
          </Panel>

          <Panel className="mb-4">
            <PanelHeader title="What the office keeps" />
            <div className="grid gap-5 px-4 pb-5 sm:px-6">
              <div>
                <h2 className="mb-1 font-semibold">Personal</h2>
                <Pairs
                  rows={[
                    ["Email", me.contact],
                    ["Date of birth", p.dob ? dayLong(p.dob) : undefined],
                    ["Gender", p.gender],
                    ["National ID", p.nid ? `•••• ${p.nid.slice(-4)}` : undefined],
                    ["Address", p.address],
                    ["Emergency contact", p.emergencyContact ? `${p.emergencyContact.name}, ${p.emergencyContact.phone}` : undefined],
                  ]}
                />
              </div>
              <div>
                <h2 className="mb-1 font-semibold">Work</h2>
                <Pairs
                  rows={[
                    ["Joined", dayLong(p.joined)],
                    ["Area", p.area],
                    ["Availability", p.availability],
                    ["Languages", p.languages?.length ? <List items={p.languages} /> : undefined],
                    ["Education", p.education],
                    ["Before Shongeachi", p.priorYears !== undefined ? `${p.priorYears} years of care work` : undefined],
                    ["Trained in", p.skills?.length ? <List items={p.skills} /> : undefined],
                    ["Checked", p.checks],
                    ["Application", p.ref],
                  ]}
                />
              </div>
            </div>
            <Note className="mx-4 mb-4 sm:mx-6">To correct anything here, call the office. Your name and username you can change below.</Note>
          </Panel>
        </>
      )}
      <AccountPanel />
    </>
  );
}
