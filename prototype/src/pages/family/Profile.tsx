/*
  The family's profile: both parents (contact, health, care), the home and who to call, the care
  team with their experience, and the plan. The owner keeps the contact and care details current;
  conditions, allergies and medicines are health records the care lead confirms, so they are shown
  here and changed through the care manager.
*/
import { Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { CompanionTags } from "../../components/CompanionAdmin";
import { List, Pairs, ParentDetails } from "../../components/FamilyDetails";
import { Choice, FormError, LongText, Section, Text, Tick, Ticks } from "../../components/forms";
import { Avatar, Button, Note, PageHeader, Panel, PanelHeader, Status } from "../../components/ui";
import { ASSISTANCE, MEMORY, MOBILITY } from "../../data/booking";
import { DISCOUNT, PLAN_ROWS, PLANS, SECOND_PARENT } from "../../data/plans";
import type { ElderId, FamilyProfile, Staff } from "../../data/types";
import { usd } from "../../lib/format";
import { useStore } from "../../state/store";
import { Contact, Tel, WithTel } from "../../components/Tel";

const NOT_SET = { value: "", label: "Not set" };
const CYCLES = { monthly: "Every month", quarterly: "Every 3 months, 3% off", yearly: "Every year, 5% off" };

function Companion({ who, today }: { who: Staff; today: string }) {
  const assigned = who.name !== "Not assigned yet";
  return (
    <li className="flex gap-3 px-4 py-3 sm:px-6">
      <Avatar name={who.name} />
      <div className="min-w-0 flex-1">
        <p className="font-bold">{who.name}</p>
        <p className="text-sm text-mauve">
          <span>{who.role}</span>. <span>{who.since}</span>
        </p>
        {assigned && who.level && (
          <div className="mt-1.5">
            <CompanionTags
              carer={{ profile: { level: who.level, joined: who.joined ?? today, skills: who.skills, phone: who.phone, checks: who.checks } }}
              today={today}
            />
          </div>
        )}
        {assigned && (
          <Pairs
            rows={[
              ["Phone", who.phone && <Tel number={who.phone} />],
              ["Checked", who.checks],
              ["Trained in", who.skills?.length ? <List items={who.skills} /> : undefined],
            ]}
          />
        )}
      </div>
    </li>
  );
}

type ElderForm = { phone: string; mobility: string; memory: string; assistance: string[]; instructions: string };
type Person = { name: string; phone: string; where: string };

function EditForm({ profile, onDone }: { profile: FamilyProfile; onDone: () => void }) {
  const { act, toast } = useStore();
  const elderForm = (id: ElderId): ElderForm => {
    const e = profile.elders[id];
    return {
      phone: e.phone ?? "",
      mobility: e.mobility ?? "",
      memory: e.memory ?? "",
      assistance: e.assistance ?? [],
      instructions: e.instructions.join("\n"),
    };
  };
  const [elders, setElders] = useState({ amma: elderForm("amma"), abba: elderForm("abba") });
  const pick = (p: Person): Person => ({ name: p.name, phone: p.phone, where: p.where });
  const [son, setSon] = useState(pick(profile.people.son));
  const [neighbour, setNeighbour] = useState(pick(profile.people.neighbour));
  const [agreed, setAgreed] = useState(Boolean(profile.people.neighbour.agreed));
  const [ownerPhone, setOwnerPhone] = useState(profile.people.daughter.phone);
  const [landmark, setLandmark] = useState(profile.landmark ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const setElder = (id: ElderId, change: Partial<ElderForm>) => setElders((all) => ({ ...all, [id]: { ...all[id], ...change } }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    const ok = await act("profile.update", { elders, son, neighbour: { ...neighbour, agreed }, ownerPhone, landmark });
    setSaving(false);
    if (!ok) return setError("Not saved. Check the details and try again.");
    toast("Saved. Your care manager sees the changes now.");
    onDone();
  };

  const parent = (id: ElderId, title: string) => {
    const e = elders[id];
    return (
      <Section title={`${title}: ${profile.elders[id].name}`}>
        <Text label="Phone" value={e.phone} onChange={(phone) => setElder(id, { phone })} inputMode="tel" />
        <Choice label="Moving about" value={e.mobility} onChange={(mobility) => setElder(id, { mobility })} options={[NOT_SET, ...MOBILITY]} />
        <Choice label="Memory" value={e.memory} onChange={(memory) => setElder(id, { memory })} options={[NOT_SET, ...MEMORY]} />
        <Ticks label="Help needed" options={ASSISTANCE} value={e.assistance} onChange={(assistance) => setElder(id, { assistance })} />
        <LongText
          label="Special care"
          hint="One thing on each line: what the care manager must know or do."
          value={e.instructions}
          onChange={(instructions) => setElder(id, { instructions })}
        />
      </Section>
    );
  };

  const contact = (title: string, value: Person, set: (p: Person) => void, hint: string) => (
    <Section title={title} hint={hint}>
      <Text label="Name" value={value.name} onChange={(name) => set({ ...value, name })} />
      <Text label="Phone" value={value.phone} onChange={(phone) => set({ ...value, phone })} inputMode="tel" />
      <Text label="Where they are" value={value.where} onChange={(where) => set({ ...value, where })} wide />
    </Section>
  );

  return (
    <form onSubmit={save} className="space-y-6 p-4 sm:p-6">
      {parent("amma", "Mother")}
      {parent("abba", "Father")}
      <Section title="You and the home">
        <Text label="Your phone" value={ownerPhone} onChange={setOwnerPhone} inputMode="tel" autoComplete="tel" />
        <Text label="Landmark near the home" hint="To find the home quickly" value={landmark} onChange={setLandmark} />
      </Section>
      {contact("Another family contact", son, setSon, "Called when you can't be reached.")}
      {contact("Neighbour", neighbour, setNeighbour, "Someone close by, for when minutes matter.")}
      <Tick
        label="They agreed to be called if a morning call is missed"
        hint="We call a neighbour only if they said yes. Without it, we go straight to you."
        checked={agreed}
        onChange={setAgreed}
      />
      <FormError text={error} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving" : "Save changes"}
        </Button>
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** The code the parents type on their phone to open their own screen of call buttons. */
function ParentsCode({ owner }: { owner: boolean }) {
  const { state, act, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const code = state.parentCode;
  if (!code) return null;
  const renew = async () => {
    if (!window.confirm("Make a new code? Your parents' phone will need the new code to open their screen again.")) return;
    setBusy(true);
    if (await act("parentCode.renew")) toast("New code made. Give it to your parents.");
    setBusy(false);
  };
  return (
    <Panel>
      <PanelHeader title="Your parents' phone screen" />
      <div className="space-y-3 px-4 pb-5 sm:px-6">
        <p className="text-sm">
          Big buttons that call 999, an ambulance, our helpline, their care manager and you, each with one tap. On their phone, open{" "}
          <Link to="/parents" className="font-semibold text-plum underline">
            the parents' screen
          </Link>{" "}
          and type this code once. Their phone then stays open.
        </p>
        <p className="tnum display text-4xl tracking-[0.2em]" aria-label={`Code ${code.split("").join(" ")}`}>
          {`${code.slice(0, 3)} ${code.slice(3)}`}
        </p>
        <p className="text-xs text-mauve">The code opens only the call buttons, nothing else of your family's records. Keep it within the family.</p>
        {owner && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void renew()}>
            Make a new code
          </Button>
        )}
      </div>
    </Panel>
  );
}

export function FamilyProfilePage() {
  const { state, user, nowStamp } = useStore();
  const [editing, setEditing] = useState(false);
  const profile = state.profile;
  if (!profile) return null;
  const { family, people, elders, emergency } = profile;
  const today = nowStamp.slice(0, 10);
  const owner = user?.role === "owner";
  const plan = PLANS.find((p) => p.id === state.plan)!;
  const monthly = Math.round(plan.price * (1 + SECOND_PARENT) * (1 - DISCOUNT[state.cycle]) * 100) / 100;
  const contact = (c: { name: string; phone: string; where?: string }) => (c.name ? <Contact c={c} /> : undefined);
  const team = [people.manager, people.backup, people.lead].filter((p, i, all) => p.name && all.findIndex((q) => q.name === p.name) === i);

  return (
    <>
      <PageHeader title="Family profile">{`${family.name}. Everything the care team knows about your parents and the home.`}</PageHeader>

      <div className="space-y-4 lg:space-y-6">
        <Panel>
          <PanelHeader
            title="Your parents"
            aside={
              owner &&
              !editing && (
                <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden className="size-4" /> Edit details
                </Button>
              )
            }
          />
          {editing ? (
            <EditForm profile={profile} onDone={() => setEditing(false)} />
          ) : (
            <div className="grid gap-5 px-4 pb-5 sm:px-6 md:grid-cols-2">
              {(["amma", "abba"] as const).map((id) => (
                <div key={id}>
                  <ParentDetails elder={elders[id]} title={id === "amma" ? "Mother" : "Father"} />
                  <div className="mt-2 text-sm">
                    <span className="text-mauve">Medicines: </span>
                    {state.medicines[id].length ? <List items={state.medicines[id].map((m) => `${m.name} ${m.dose}`)} /> : <span>None confirmed yet</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!editing && (
            <Note className="mx-4 mb-4 sm:mx-6">
              Conditions, allergies and medicines are health records. To change them, tell your care manager: the care lead confirms each change. See the{" "}
              <Link to="/family/health" className="font-semibold text-plum underline">
                health record
              </Link>
              .
            </Note>
          )}
        </Panel>

        <ParentsCode owner={owner} />

        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          <Panel>
            <PanelHeader title="Care team" />
            <ul className="divide-y divide-line border-t border-line">
              {team.map((p) => (
                <Companion key={p.name} who={p} today={today} />
              ))}
            </ul>
            <p className="px-4 py-3 text-sm sm:px-6">
              <Link to="/family/settings" className="font-semibold text-plum underline">
                Ask for a different care manager
              </Link>
            </p>
          </Panel>

          <Panel>
            <PanelHeader title="Plan" aside={state.cancelled ? <Status tone="off">Ending</Status> : <Status tone="ok">Active</Status>} />
            <div className="space-y-3 px-4 pb-5 sm:px-6">
              <p>
                <span className="display text-xl">{plan.name}</span>{" "}
                <span lang="bn" className="text-mauve">
                  {plan.bangla}
                </span>
              </p>
              <Pairs
                rows={[
                  ["Billed", CYCLES[state.cycle]],
                  ["Each month", `${usd(monthly)}, both parents`],
                  ...PLAN_ROWS.slice(0, 4).map((r): [string, string] => [r.label, r.get(plan)]),
                ]}
              />
              <Link to="/family/plan" className="inline-block text-sm font-semibold text-plum underline">
                Change, pause or see invoices
              </Link>
            </div>
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Home and contacts" />
          <div className="grid gap-5 px-4 pb-5 sm:px-6 md:grid-cols-2">
            <Pairs
              rows={[
                ["Home", family.home],
                ["Landmark", profile.landmark],
                ["Owner", contact(people.daughter)],
                ["Family", contact(people.son)],
                ["Neighbour", contact(people.neighbour)],
              ]}
            />
            <div>
              <h3 className="mb-1 font-semibold">Emergency plan</h3>
              <Pairs
                rows={[
                  ["Hospital", emergency.hospital || "Not chosen yet"],
                  ["Ambulance", emergency.ambulance && <WithTel text={emergency.ambulance} />],
                  ["Key holder", emergency.keyHolder],
                  ["Decides", emergency.decision],
                  ["Pays", emergency.payer],
                ]}
              />
              <Link to="/family/card" className="mt-2 inline-block text-sm font-semibold text-plum underline">
                See the emergency card
              </Link>
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
