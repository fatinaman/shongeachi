import { ChevronRight, KeyRound, LifeBuoy, LogOut } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button, PageHeader, Panel } from "../../components/ui";
import { FAMILY } from "../../data/seed";
import { ContactDialog, FAMILY_NAV } from "../../layouts/FamilyLayout";
import { familyPlace, useStore } from "../../state/store";

const HINTS: Record<string, string> = {
  "/family/profile": "Parents, contacts, care team and plan",
  "/family/health": "Medicines, allergies, one-page summary",
  "/family/checkin": "History, times, travel pauses",
  "/family/card": "Printed card and emergency plan",
  "/family/plan": "Plan, invoices, pause or cancel",
  "/family/settings": "Members, consent, complaints",
};

export function More() {
  const [contact, setContact] = useState(false);
  const { state, signOut } = useStore();
  return (
    <>
      <PageHeader title="More">{`${FAMILY.name}, ${familyPlace(state)}.`}</PageHeader>
      <Panel>
        <ul className="divide-y divide-line">
          {FAMILY_NAV.filter((n) => HINTS[n.to]).map((n) => (
            <li key={n.to}>
              <Link to={n.to} className="flex items-center gap-3 px-4 py-3.5 hover:bg-sand/70">
                <n.icon aria-hidden className="size-5 text-plum" />
                <span className="flex-1">
                  <span className="block font-semibold">{n.label}</span>
                  <span className="block text-xs text-mauve">{HINTS[n.to]}</span>
                </span>
                <ChevronRight aria-hidden className="size-4 text-mauve" />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className="mt-4">
        <Link to="/family/account" className="flex items-center gap-3 px-4 py-3.5 hover:bg-sand/70">
          <KeyRound aria-hidden className="size-5 text-plum" />
          <span className="flex-1">
            <span className="block font-semibold">Your account</span>
            <span className="block text-xs text-mauve">Name, username and password</span>
          </span>
          <ChevronRight aria-hidden className="size-4 text-mauve" />
        </Link>
      </Panel>
      <Button size="lg" className="mt-4 w-full" onClick={() => setContact(true)}>
        <LifeBuoy aria-hidden className="size-5" /> Reach a person
      </Button>
      <Link to="/" onClick={() => void signOut()} className="mt-3 flex min-h-11 items-center justify-center gap-2 text-sm font-semibold text-plum">
        <LogOut aria-hidden className="size-4" /> Sign out
      </Link>
      <ContactDialog open={contact} onClose={() => setContact(false)} />
    </>
  );
}
