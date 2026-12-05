/*
  Office, administrator: the families, their members, and the care managers who serve them.
  One care manager can serve many families; each family has one main care manager and any
  number of backups. Every change is checked and recorded by the server.
*/
import { useState, type FormEvent } from "react";
import { monthlyFee } from "../data/booking";
import { PLANS } from "../data/plans";
import type { FamilyAdmin, PlanId } from "../data/types";
import { dayLong, dayMonth, usd } from "../lib/format";
import { useStore } from "../state/store";
import { FamilyDetails } from "./FamilyDetails";
import { Button, cx, Field, inputClass, PanelHeader } from "./ui";

const LINK = "inline-flex min-h-8 items-center text-xs font-semibold text-plum underline underline-offset-4 hover:text-ink";

/**
  FR-35: why a family's emergency facts need checking with them now, or "" when they don't:
  never confirmed, the 90-day date is within two weeks, or a medicine changed since.
*/
export function emergencyDue(f: Pick<FamilyAdmin, "profile" | "medicinesChanged">, today: string) {
  const { confirmed, reviewBy } = f.profile.emergency;
  if (!confirmed) return "Not confirmed with the family yet";
  if (f.medicinesChanged > confirmed) return `A medicine changed on ${dayMonth(f.medicinesChanged)}`;
  const soon = new Date(Date.parse(`${today}T00:00:00Z`) + 14 * 86_400_000).toISOString().slice(0, 10);
  if (reviewBy && reviewBy <= soon) return reviewBy < today ? `Check was due on ${dayMonth(reviewBy)}` : `Check by ${dayMonth(reviewBy)}`;
  return "";
}

function EmergencyCheck({ family }: { family: FamilyAdmin }) {
  const { act, toast, nowStamp } = useStore();
  const [busy, setBusy] = useState(false);
  const due = emergencyDue(family, nowStamp.slice(0, 10));
  const { confirmed, reviewBy } = family.profile.emergency;
  return (
    <div className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 text-sm md:col-span-3", due && "font-semibold text-amber-ink")}>
      <span>
        <span>Emergency facts:</span>{" "}
        {confirmed ? <span>{`confirmed ${dayMonth(confirmed)}, next check by ${dayMonth(reviewBy)}`}</span> : <span>not confirmed yet</span>}
        {due && (
          <>
            . <span>{due}</span>
          </>
        )}
      </span>
      {due && (
        <button
          type="button"
          className={LINK}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            if (await act("emergency.confirm", { family: family.id })) toast("Recorded. The next check is in 90 days.");
            setBusy(false);
          }}
        >
          Checked with the family today
        </button>
      )}
    </div>
  );
}

function Companions({ family }: { family: FamilyAdmin }) {
  const { state, act } = useStore();
  const [adding, setAdding] = useState("");
  const free = state.carers.filter((c) => !family.companions.some((f) => f.id === c.id));

  return (
    <div>
      <h4 className="text-xs font-semibold text-mauve">Care managers</h4>
      {family.companions.length === 0 && <p className="text-sm font-semibold text-rose">None yet. Choose a main care manager.</p>}
      <ul className="mt-1 space-y-2">
        {family.companions.map((c) => (
          <li key={c.id} className="text-sm">
            <span className="flex flex-wrap items-center gap-x-2">
              <span className="font-semibold">{c.name}</span>
              <span className={cx("rounded-full px-2 text-xs font-semibold", c.main ? "bg-plum-tint text-plum" : "bg-sand-deep text-mauve")}>
                {c.main ? "Main" : "Backup"}
              </span>
              <span className="text-xs text-mauve">since {dayMonth(c.since)}</span>
            </span>
            <span className="flex flex-wrap gap-x-4">
              {!c.main && (
                <button type="button" className={LINK} onClick={() => void act("carer.assign", { family: family.id, user: c.id, main: true })}>
                  Make main
                </button>
              )}
              <button
                type="button"
                className={LINK}
                aria-label={`Take ${c.name} off the ${family.name}`}
                onClick={() => void act("carer.unassign", { family: family.id, user: c.id })}
              >
                Take off
              </button>
            </span>
          </li>
        ))}
      </ul>
      {free.length > 0 && (
        <form
          className="mt-2 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!adding) return;
            void act("carer.assign", { family: family.id, user: adding, main: family.companions.length === 0 }).then((ok) => ok && setAdding(""));
          }}
        >
          <label className="sr-only" htmlFor={`add-${family.id}`}>
            {`Add a care manager to the ${family.name}`}
          </label>
          <select id={`add-${family.id}`} className={`${inputClass} max-w-60`} value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">Add a care manager</option>
            {free.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm" disabled={!adding}>
            {family.companions.length === 0 ? "Add as main" : "Add as backup"}
          </Button>
        </form>
      )}
    </div>
  );
}

const blank = { name: "", city: "", home: "", ownerName: "", ownerContact: "", ammaName: "", ammaAge: "", abbaName: "", abbaAge: "" };

function NewFamily({ onDone }: { onDone: () => void }) {
  const { act, toast } = useStore();
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof blank, label: string, extra: { type?: string; hint?: string; autoComplete?: string } = {}) => (
    <Field label={label} hint={extra.hint}>
      {(id, describedBy) => (
        <input
          id={id}
          aria-describedby={describedBy}
          type={extra.type ?? "text"}
          autoComplete={extra.autoComplete ?? "off"}
          className={inputClass}
          value={f[key]}
          onChange={(e) => setF({ ...f, [key]: e.target.value })}
          required={key !== "city"}
        />
      )}
    </Field>
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await act("family.create", {
      name: f.name.trim().toLowerCase().endsWith("family") ? f.name.trim() : `${f.name.trim()} family`,
      city: f.city,
      home: f.home,
      owner: { name: f.ownerName, contact: f.ownerContact },
      amma: { name: f.ammaName, age: Number(f.ammaAge) },
      abba: { name: f.abbaName, age: Number(f.abbaAge) },
    });
    setBusy(false);
    if (!ok) return;
    toast("Family added. The owner can sign in with their email.");
    setF(blank);
    onDone();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="grid grid-cols-1 gap-3 border-t border-line px-4 py-4 sm:grid-cols-2 sm:px-6">
      {field("name", "Family name", { hint: "For example: Hossain" })}
      {field("city", "Where the owner lives", { hint: "City, for time zones and invoices" })}
      <div className="sm:col-span-2">{field("home", "Parents' home in Dhaka", { hint: "Full address, for visits and the emergency card" })}</div>
      {field("ownerName", "Owner's full name")}
      {field("ownerContact", "Owner's email", { type: "email", hint: "They sign in with a code sent here" })}
      {field("ammaName", "Mother's full name")}
      {field("ammaAge", "Mother's age", { type: "number" })}
      {field("abbaName", "Father's full name")}
      {field("abbaAge", "Father's age", { type: "number" })}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          Add family
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function FamilyAccounts() {
  const { state } = useStore();
  const [adding, setAdding] = useState(false);
  const plan = (id: string) => PLANS.find((p) => p.id === id)?.name ?? id;

  return (
    <>
      <PanelHeader
        title={`Families (${state.allFamilies.length})`}
        aside={
          !adding && (
            <Button size="sm" onClick={() => setAdding(true)}>
              Add a family
            </Button>
          )
        }
      />
      {adding && <NewFamily onDone={() => setAdding(false)} />}
      <ul className="divide-y divide-line border-t border-line">
        {state.allFamilies.map((f) => (
          <li key={f.id} className="grid grid-cols-1 gap-3 px-4 py-4 sm:px-6 md:grid-cols-[14rem_minmax(0,1fr)_minmax(0,1.3fr)]">
            <div>
              <h3 className="font-bold">{f.name}</h3>
              <p className="text-sm text-mauve">
                {f.city && <span>{`Owner in ${f.city}`}</span>}
                {f.city && ". "}
                <span>{`${plan(f.plan)} plan`}</span>
              </p>
              <p className="tnum text-sm text-mauve">{`${usd(monthlyFee(f.plan as PlanId, f.cycle))} a month, paid ${f.cycle}`}</p>
              <p className="text-sm text-mauve">
                {f.visits ? `${f.visits} visits recorded, the last on ${dayLong(f.lastVisit.slice(0, 10))}` : "No visits recorded yet"}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-mauve">Family accounts</h4>
              <ul className="text-sm">
                {f.members.map((m) => (
                  <li key={m.id}>
                    {m.name} <span className="text-mauve">({m.role})</span>
                    <span className="block text-xs break-all text-mauve">{m.contact}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Companions family={f} />
            <EmergencyCheck family={f} />
            <details className="md:col-span-3">
              <summary className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold text-plum underline underline-offset-4">
                Parents, home and emergency plan
              </summary>
              <div className="mt-3 rounded-control border border-line bg-white p-4">
                <FamilyDetails profile={f.profile} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
