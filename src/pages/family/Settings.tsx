import { Download, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Avatar, Button, Field, inputClass, Note, PageHeader, Panel, PanelHeader, Status, Switch } from "../../components/ui";
import { PEOPLE } from "../../data/seed";
import { dayMonth } from "../../lib/format";
import { api, useStore } from "../../state/store";

const CONSENTS = [
  { purpose: "Visits and care", granted: true, how: "Voice recording, 2 Oct" },
  { purpose: "Morning call", granted: true, how: "Voice recording, 2 Oct. Amma only" },
  { purpose: "Health record", granted: true, how: "Voice recording, 2 Oct" },
  { purpose: "Sharing with you", granted: true, how: "Voice recording, 2 Oct, except money worries" },
  { purpose: "Emergency page", granted: true, how: "Signed and witnessed, 28 Nov" },
];

export function Settings() {
  const { state, act, toast } = useStore();
  const [name, setName] = useState("");
  const [role, setRole] = useState("Viewer");
  const [complaint, setComplaint] = useState("");
  const [deleteAsked, setDeleteAsked] = useState(false);

  const ROLE_TEXT: Record<string, { role: string; can: string }> = {
    owner: { role: "Owner and payer", can: "Approves spending, manages billing. Signs in with a code." },
    member: { role: "Member", can: "Sees everything shared and can approve spending." },
    viewer: { role: "Viewer", can: "Sees status and care items." },
  };
  const members = [
    ...state.members.map((m) => ({ name: m.name, ...(ROLE_TEXT[m.role] ?? ROLE_TEXT.viewer) })),
    ...state.invited.map((m) => ({ ...m, can: "Invitation sent." })),
  ];

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !(await act("member.invite", { name, role }))) return;
    setName("");
    toast(`Invitation added. Share the app with ${name.trim()} and the office will link their account to your family.`);
  };

  const raise = async (e: FormEvent) => {
    e.preventDefault();
    if (!complaint.trim() || !(await act("complaint.add", { text: complaint }))) return;
    setComplaint("");
    toast("Complaint received. Someone replies today.");
  };

  const setChannel = (key: keyof typeof state.channels, value: boolean) => {
    void act("channels.set", { ...state.channels, [key]: value });
  };

  const exportData = async () => {
    let data: object;
    try {
      data = await api<object>("/export");
    } catch (error) {
      return toast((error as Error).message);
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shongeachi-sample-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader title="Family and privacy">Who sees what, who may spend, and what your parents have agreed to.</PageHeader>

      <div className="space-y-4 lg:space-y-6">
        <Panel>
          <PanelHeader title="Family members" />
          <ul className="divide-y divide-line border-t border-line">
            {members.map((m) => (
              <li key={m.name} className="flex items-start gap-3 px-4 py-3 sm:px-6">
                <Avatar name={m.name} tone="amber" />
                <span className="min-w-0">
                  <span className="block font-semibold">{m.name}</span>
                  <span className="block text-sm">{m.role}</span>
                  <span className="block text-xs text-mauve">{m.can}</span>
                </span>
              </li>
            ))}
          </ul>
          <form onSubmit={invite} className="flex flex-wrap items-end gap-3 border-t border-line px-4 py-4 sm:px-6">
            <Field label="Name" className="min-w-44 flex-1">
              {(id) => <input id={id} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
            <Field label="Role" className="w-36">
              {(id) => (
                <select id={id} className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>
                  <option>Member</option>
                  <option>Viewer</option>
                </select>
              )}
            </Field>
            <Button type="submit" variant="secondary" disabled={!name.trim()}>
              Invite
            </Button>
          </form>
        </Panel>

        <Panel>
          <PanelHeader title="The people who visit and call" />
          <ul className="divide-y divide-line border-t border-line">
            {[PEOPLE.manager, PEOPLE.backup, PEOPLE.caller].map((p) => (
              <li key={p.name} className="flex items-start gap-3 px-4 py-3 sm:px-6">
                <Avatar name={p.name} />
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {p.name}, {p.role.toLowerCase()}
                  </span>
                  <span className="block text-sm">{p.checks}</span>
                  <span className="block text-xs text-mauve">{p.since}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="border-t border-line px-4 py-3 text-sm sm:px-6">
            <p className="max-w-[65ch]">
              None of them may take cash, cards, PINs or documents without a logged, approved task. Your parents can reach the office directly without the care
              manager knowing.
            </p>
            <Button
              variant="secondary"
              className="mt-3"
              onClick={async () =>
                (await act("request.note", { what: "carer" })) && toast("Request noted. The care lead calls you today, and your parents separately.")
              }
            >
              Ask for a different care manager
            </Button>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="What Amma has agreed to" />
          <ul className="divide-y divide-line border-t border-line">
            {CONSENTS.map((c) => (
              <li key={c.purpose} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
                <span>
                  <span className="block font-semibold">{c.purpose}</span>
                  <span className="block text-xs text-mauve">{c.how}. Recorded by Rumana.</span>
                </span>
                <Status tone={c.granted ? "ok" : "off"}>{c.granted ? "Agreed" : "Declined"}</Status>
              </li>
            ))}
          </ul>
          <div className="space-y-3 border-t border-line px-4 py-4 sm:px-6">
            <p className="flex items-start gap-2 text-sm">
              <EyeOff aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>Amma keeps money worries private. You will see that something was withheld, not what it was.</span>
            </p>
            <Note>Only your parent can change these, by telling the care manager or the desk. No screen needed, and anything withdrawn stops at once.</Note>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="How we reach you" />
          <div className="border-t border-line px-4 py-2 sm:px-6">
            <Switch label="WhatsApp" checked={state.channels.whatsapp} onChange={(v) => setChannel("whatsapp", v)} />
            <Switch label="SMS" checked={state.channels.sms} onChange={(v) => setChannel("sms", v)} />
            <Switch label="Email" checked={state.channels.email} onChange={(v) => setChannel("email", v)} />
            <p className="pb-2 text-xs text-mauve">Urgent alerts can't all be switched off. If one way fails, we try another.</p>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Complaints" />
          <ul className="divide-y divide-line border-t border-line">
            {state.complaints.map((c) => (
              <li key={c.id} className="px-4 py-3 sm:px-6">
                <p className="text-sm">{c.text}</p>
                <p className="text-xs text-mauve">
                  {c.id}, raised {dayMonth(c.raised)}. {c.status}
                </p>
              </li>
            ))}
          </ul>
          <form onSubmit={raise} className="space-y-3 border-t border-line px-4 py-4 sm:px-6">
            <Field label="Something went wrong?" hint="Acknowledged the same day. Resolved or explained within 5 days.">
              {(id, hint) => (
                <textarea
                  id={id}
                  aria-describedby={hint}
                  rows={3}
                  className={`${inputClass} py-2`}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                />
              )}
            </Field>
            <Button type="submit" variant="secondary" disabled={!complaint.trim()}>
              Send complaint
            </Button>
          </form>
        </Panel>

        <Panel className="p-4 sm:p-6">
          <h2 className="display text-lg">Your data</h2>
          <p className="mt-1 max-w-[65ch] text-sm">Download a copy at any time. If you ask us to delete, we keep only what the law requires.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={exportData}>
              <Download aria-hidden className="size-4" /> Download sample export
            </Button>
            <Button
              variant="quiet"
              disabled={deleteAsked}
              onClick={async () => {
                if (!(await act("request.note", { what: "deletion" }))) return;
                setDeleteAsked(true);
                toast("Deletion request recorded. We confirm by phone before anything is removed.");
              }}
            >
              {deleteAsked ? "Deletion requested" : "Ask us to delete our data"}
            </Button>
          </div>
        </Panel>
      </div>
    </>
  );
}
