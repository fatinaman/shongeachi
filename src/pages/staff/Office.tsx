/*
  Office: accounts, plan configuration, care lead confirmations, invoices and the audit log.
  The care lead checks medicines; only the administrator sees the audit log and new requests.
*/
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Bookings } from "../../components/BookingAdmin";
import { Applications, CompanionList } from "../../components/CompanionAdmin";
import { CompanionMap } from "../../components/CompanionMap";
import { PhoneRequests } from "../../components/CompanionRecord";
import { ReportsToCheck } from "../../components/ReportCheck";
import { Records } from "../../components/RecordsAdmin";
import { DraftCheck } from "../../components/DraftCheck";
import { emergencyDue, FamilyAccounts } from "../../components/FamilyAccounts";
import { DEMO_PEOPLE } from "../../components/SignInGate";
import { Button, Panel, PanelHeader, Segmented } from "../../components/ui";
import { IDEAL_ELDERS, MAX_ELDERS } from "../../data/companions";
import { PLANS } from "../../data/plans";
import { StaffShell } from "../../layouts/StaffShell";
import { dayLong, dhakaStamp, stamp, taka, time } from "../../lib/format";
import { useStore } from "../../state/store";

type Tab = "overview" | "accounts" | "bookings" | "companions" | "records" | "plans" | "drafts" | "reports" | "invoices" | "audit";
const TABS: Tab[] = ["overview", "accounts", "bookings", "companions", "records", "plans", "drafts", "reports", "invoices", "audit"];

/** A table on wide screens, label and value pairs on phones. */
function Rows({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <>
      <table className="hidden w-full text-left text-sm md:table">
        <thead className="text-xs text-mauve">
          <tr className="border-y border-line">
            {head.map((h) => (
              <th key={h} className="px-6 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.join("|")} className="align-top">
              {r.map((c, i) => (
                <td key={i} className="tnum px-6 py-2.5">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-line border-t border-line md:hidden">
        {rows.map((r) => (
          <li key={r.join("|")} className="px-4 py-3">
            <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 text-sm">
              {r.map((c, i) => (
                <div key={i} className="contents">
                  <dt className="text-mauve">{head[i]}</dt>
                  <dd className="break-words">{c}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Shown where this account may not look, with the demo shortcut to the one that may. */
function Only({ role }: { role: "lead" | "admin" }) {
  const { demo, signInDemo } = useStore();
  const person = DEMO_PEOPLE[role];
  return (
    <div className="px-4 pb-5 sm:px-6">
      <p className="text-sm">{role === "lead" ? "Only the care lead can see and confirm these." : "Only an administrator can see this."}</p>
      {demo && (
        <Button className="mt-3" onClick={() => void signInDemo(person.id)}>
          {`Continue as ${person.name}, ${person.what}`}
        </Button>
      )}
    </div>
  );
}

/** The office at a glance: what is waiting, and how full the companions are. */
function Overview({ go }: { go: (tab: Tab) => void }) {
  const { state, nowStamp } = useStore();
  const month = nowStamp.slice(0, 7);
  const parents = state.allFamilies.length * 2;
  const noMain = state.allFamilies.filter((f) => !f.companions.some((c) => c.main));
  const busy = state.carers.filter((c) => c.elders > IDEAL_ELDERS);
  const full = state.carers.filter((c) => c.elders >= MAX_ELDERS);
  const booked = state.bookings.filter((b) => b.status === "requested");
  const applying = state.applications.filter((a) => a.status === "interview" || a.status === "interviewed");
  const next = state.applications.filter((a) => a.status === "interview" && a.interview >= nowStamp).sort((a, b) => a.interview.localeCompare(b.interview))[0];
  const voices = state.allMedia.filter((m) => m.kind === "voice" && m.at.startsWith(month));
  const spent = state.allLedger.filter((l) => l.date.startsWith(month)).reduce((sum, l) => sum + l.vendorCost + l.fee, 0);
  const served = state.carers.filter((c) => c.elders > 0);
  const asked = state.requests.filter((r) => r.status === "open");
  const recheck = state.allFamilies.filter((f) => emergencyDue(f, nowStamp.slice(0, 10)));

  const cards: { title: string; value: string; detail: string; tab: Tab; alert?: boolean }[] = [
    {
      title: "Bookings waiting",
      value: String(booked.length),
      detail: booked.length ? "Choose a care manager and confirm the first visit." : "Nothing to confirm.",
      tab: "bookings",
      alert: booked.length > 0,
    },
    {
      title: "People applying",
      value: String(applying.length),
      detail: next ? `Next interview: ${next.data.name}, ${dayLong(next.interview)} at ${time(dhakaStamp(next.interview))}` : "No interviews booked.",
      tab: "companions",
    },
    {
      title: "Families",
      value: String(state.allFamilies.length),
      detail: noMain.length ? `${noMain.length} without a main care manager` : `${parents} parents, every family with a care manager`,
      tab: "accounts",
      alert: noMain.length > 0,
    },
    {
      title: "Companions",
      value: String(state.carers.length),
      detail: served.length
        ? `${(served.reduce((s, c) => s + c.elders, 0) / served.length).toFixed(1)} parents each on average. ${busy.length} above 6, ${full.length} full.`
        : "None serving families yet.",
      tab: "companions",
      alert: full.length > 0,
    },
    ...(asked.length
      ? [{ title: "Phone numbers to change", value: String(asked.length), detail: "Companions asked for a new number.", tab: "companions" as Tab, alert: true }]
      : []),
    ...(recheck.length
      ? [
          {
            title: "Emergency facts to check",
            value: String(recheck.length),
            detail: "Every 90 days and after a medicine changes, with the family.",
            tab: "accounts" as Tab,
            alert: true,
          },
        ]
      : []),
    { title: "Voice notes this month", value: String(voices.length), detail: "From visits, with the parents' consent.", tab: "records" },
    { title: "Spent for families this month", value: taka(spent), detail: "With receipts, approved by the families.", tab: "records" },
  ];

  return (
    <>
      <PanelHeader title="At a glance" />
      <ul className="grid gap-3 px-4 pb-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        {cards.map((c) => (
          <li key={c.title}>
            <button
              type="button"
              onClick={() => go(c.tab)}
              className={`flex h-full w-full flex-col rounded-control border bg-white p-4 text-left hover:border-line-strong ${c.alert ? "border-amber" : "border-line"}`}
            >
              <span className="text-sm font-semibold text-mauve">{c.title}</span>
              <span className="tnum display text-3xl">{c.value}</span>
              <span className="mt-1 text-sm">{c.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Office() {
  const { state, user } = useStore();
  const [params] = useSearchParams();
  const lead = user?.role === "lead";
  const asked = params.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(asked && TABS.includes(asked) ? asked : lead ? "drafts" : "overview");
  // A link to another section while the office is open, such as from the family's booking page.
  useEffect(() => {
    if (asked && TABS.includes(asked)) setTab(asked);
  }, [asked]);
  const booked = state.bookings.filter((b) => b.status === "requested").length;
  const waiting = state.applications.filter((a) => a.status === "interview" || a.status === "interviewed").length;

  return (
    <StaffShell who={user?.name ?? ""}>
      <h1 tabIndex={-1} className="display mb-3 text-2xl">
        Office
      </h1>
      <Segmented
        label="Section"
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "overview", label: "Overview" },
          { value: "accounts", label: "Accounts" },
          { value: "bookings", label: booked ? `Bookings (${booked} waiting)` : "Bookings" },
          { value: "companions", label: waiting ? `Companions (${waiting} applying)` : "Companions" },
          { value: "records", label: "Voice notes and receipts" },
          { value: "plans", label: "Plans" },
          { value: "drafts", label: state.drafts.length ? `Medicine drafts (${state.drafts.length})` : "Medicine drafts" },
          { value: "reports", label: state.reportsToCheck.length ? `Visit reports (${state.reportsToCheck.length})` : "Visit reports" },
          { value: "invoices", label: "Invoices" },
          { value: "audit", label: "Audit log" },
        ]}
      />

      <Panel>
        {tab === "overview" &&
          (lead ? (
            <>
              <PanelHeader title="At a glance" />
              <Only role="admin" />
            </>
          ) : (
            <Overview go={setTab} />
          ))}
        {tab === "records" &&
          (lead ? (
            <>
              <PanelHeader title="Voice notes and receipts" />
              <Only role="admin" />
            </>
          ) : (
            <Records />
          ))}
        {tab === "accounts" &&
          (lead ? (
            <>
              <PanelHeader title="Families" />
              <Rows head={["Family", "Area"]} rows={state.families.map((f) => [f.name, f.area])} />
            </>
          ) : (
            <FamilyAccounts />
          ))}
        {tab === "bookings" &&
          (lead ? (
            <>
              <PanelHeader title="Bookings" />
              <Only role="admin" />
            </>
          ) : (
            <Bookings />
          ))}
        {tab === "companions" &&
          (lead ? (
            <>
              <PanelHeader title="Companions" />
              <Only role="admin" />
            </>
          ) : (
            <>
              <CompanionMap />
              <PhoneRequests />
              <Applications />
              <CompanionList />
            </>
          ))}
        {tab === "plans" && (
          <>
            <PanelHeader title="Plan configuration" aside={<span className="text-xs text-mauve">Read only in this prototype</span>} />
            <Rows
              head={["Plan", "Monthly", "Visits", "Flexible hours", "Calls"]}
              rows={PLANS.map((p) => [p.name, `US$${p.price}`, String(p.visits), String(p.hours), p.calls])}
            />
          </>
        )}
        {tab === "accounts" && !lead && state.leads.length > 0 && (
          <>
            <PanelHeader title="New joining requests" />
            <Rows
              head={["When (Dhaka)", "Name", "Email", "Lives in", "Parents' area", "Notes"]}
              rows={state.leads.map((l) => [stamp(l.at), l.name, l.email, l.city, `${l.area} (${l.who})`, l.notes || "None"])}
            />
          </>
        )}
        {tab === "reports" &&
          (lead ? (
            <ReportsToCheck />
          ) : (
            <>
              <PanelHeader title="Visit reports to approve" />
              <Only role="lead" />
            </>
          ))}
        {tab === "drafts" && (
          <>
            <PanelHeader title="Confirm against the prescription" aside={<span className="text-xs text-mauve">For the care lead</span>} />
            {!lead ? (
              <Only role="lead" />
            ) : (
              <>
                {state.drafts.map((d) => (
                  <DraftCheck key={d.id} draft={d} />
                ))}
                {state.drafts.length === 0 && (
                  <p className="px-4 pb-5 text-sm sm:px-6">Nothing waiting. Confirmed medicines are on the family's health record and emergency card.</p>
                )}
              </>
            )}
          </>
        )}
        {tab === "invoices" && (
          <>
            <PanelHeader title="Invoices" />
            <Rows
              head={["Number", "Family", "Amount", "How paid", "Status"]}
              rows={[
                ["INV-1042", "Rahman", "US$130.90", "Bank transfer, recorded by hand", "Paid"],
                ["INV-1043", "Chowdhury (sample)", "US$219.00", "Payment link", "Paid"],
                ["INV-1044", "Das (sample)", "US$59.00", "Awaiting", "Grace until 8 Dec"],
              ]}
            />
          </>
        )}
        {tab === "audit" && (
          <>
            <PanelHeader title="Reads and changes of sensitive data" aside={<span className="text-xs text-mauve">Entries can't be edited</span>} />
            {lead ? <Only role="admin" /> : <Rows head={["When (Dhaka)", "Who", "What"]} rows={state.audit.map((a) => [stamp(a.at), a.who, a.what])} />}
          </>
        )}
      </Panel>
    </StaffShell>
  );
}
