import { LangToggle } from "../i18n/LangToggle";
import { CallLink } from "../components/Tel";
import {
  Bell,
  CalendarCheck,
  CircleUser,
  ClipboardList,
  HeartPulse,
  House,
  IdCard,
  LifeBuoy,
  MessageCircle,
  Menu,
  Phone,
  ReceiptText,
  Repeat,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { DemoPanel } from "../components/DemoPanel";
import { Logo } from "../components/Logo";
import { Button, buttonClass, cx, Dialog } from "../components/ui";
import { FAMILY, PEOPLE } from "../data/seed";
import { FamilySwitcher } from "../components/FamilySwitcher";
import { BookingStatus } from "../pages/family/BookingStatus";
import { cityById } from "../lib/format";
import { familyPlace, needsApproval, overdueItems, useStore } from "../state/store";

export const FAMILY_NAV = [
  { to: "/family", label: "Today", icon: House, end: true },
  { to: "/family/care", label: "Care items", icon: ClipboardList },
  { to: "/family/visits", label: "Visits", icon: CalendarCheck },
  { to: "/family/money", label: "Money", icon: ReceiptText },
  { to: "/family/health", label: "Health record", icon: HeartPulse },
  { to: "/family/profile", label: "Family profile", icon: Users },
  { to: "/family/checkin", label: "Morning call", icon: Bell },
  { to: "/family/card", label: "Emergency card", icon: IdCard },
  { to: "/family/plan", label: "Plan and billing", icon: Repeat },
  { to: "/family/settings", label: "Family and privacy", icon: CircleUser },
];

const TABS = [FAMILY_NAV[0], FAMILY_NAV[1], FAMILY_NAV[2], FAMILY_NAV[3], { to: "/family/more", label: "More", icon: Menu, end: false }];
const MORE_PATHS = ["/family/more", "/family/profile", "/family/health", "/family/checkin", "/family/card", "/family/plan", "/family/settings"];

/** WhatsApp chat with a number: "https://wa.me/8801396203929". */
const whatsApp = (number: string) => `https://wa.me/${number.replace(/\D/g, "")}`;

export function ContactDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Reach a person">
      <div className="space-y-3">
        <div className="rounded-control border-2 border-rose/50 p-4">
          <p className="font-bold">Something urgent</p>
          <p className="mt-1 text-sm text-mauve">
            Answered by a person at any hour. We aim for within 5 minutes. For a medical emergency in Dhaka, call 999 first.
          </p>
          <CallLink number={PEOPLE.desk.phone} className={buttonClass("primary", "md", "mt-3 w-full")}>
            <Phone aria-hidden className="size-4" /> <span>Call the urgent line</span>
          </CallLink>
          <p className="tnum mt-1 text-center text-sm text-mauve">{PEOPLE.desk.phone}</p>
        </div>
        <div className="rounded-control border border-line p-4">
          <p className="font-bold">Everything else</p>
          <p className="mt-1 text-sm text-mauve">We reply within 2 hours between 8 am and 10 pm Dhaka time.</p>
          <div className="mt-3 grid gap-2">
            <a href={whatsApp(PEOPLE.manager.phone)} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
              <MessageCircle aria-hidden className="size-4" /> <span>{`Message ${PEOPLE.manager.name.split(" ")[0]} on WhatsApp`}</span>
            </a>
            <a href={whatsApp(PEOPLE.desk.phone)} target="_blank" rel="noreferrer" className={buttonClass("secondary")}>
              <MessageCircle aria-hidden className="size-4" /> <span>Message the desk</span>
            </a>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

export function FamilyLayout() {
  const { state, user, signOut } = useStore();
  const { pathname } = useLocation();
  const [contact, setContact] = useState(false);
  // The same three things listed under "Needs you": approvals, overdue items and finished work to check.
  const waiting = needsApproval(state.items).length + overdueItems(state.items).length + state.items.filter((i) => i.state === "done").length;
  const badge = (to: string) =>
    to === "/family/care" && waiting > 0 ? (
      <span className="tnum grid h-5 min-w-5 place-items-center rounded-full bg-amber px-1 text-2xs font-bold text-ink">
        {waiting}
        <span className="sr-only"> need attention</span>
      </span>
    ) : null;

  // Booked but not yet confirmed, or not added to a family yet.
  if (!state.familyId) return <BookingStatus />;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only z-50 rounded-control bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col overflow-y-auto px-3 py-5 lg:flex">
        <Link to="/family" className="px-3">
          <Logo />
          <span className="block font-voice text-base text-mauve">Together, a little longer.</span>
        </Link>
        <p className="mt-6 px-3 text-sm font-semibold">{FAMILY.name}</p>
        <p className="px-3 text-xs text-mauve">{familyPlace(state)}</p>
        <FamilySwitcher className="mt-2 px-3" />
        <nav aria-label="Family" className="mt-3 space-y-0.5">
          {FAMILY_NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cx(
                  "flex min-h-10 items-center gap-3 rounded-control px-3 text-sm font-semibold",
                  isActive ? "bg-plum text-cream" : "text-ink hover:bg-cream/70",
                )
              }
            >
              <n.icon aria-hidden className="size-4.5" />
              <span className="flex-1">{n.label}</span>
              {badge(n.to)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto pt-6">
          <LangToggle className="mb-2 w-full" />
          <Button variant="secondary" className="w-full" onClick={() => setContact(true)}>
            <LifeBuoy aria-hidden className="size-4" /> Reach a person
          </Button>
          <div className="mt-3 flex items-center justify-between gap-2 px-3 text-xs text-mauve">
            <span>
              {user?.name}
              <br />
              {cityById(state.city).label}
            </span>
            <Link to="/" onClick={() => void signOut()} className="inline-flex min-h-10 items-center font-semibold text-plum underline">
              Sign out
            </Link>
          </div>
        </div>
      </aside>

      {/* On wide screens the pages sit on a cream sheet over the light. */}
      <div className="min-w-0 lg:my-4 lg:mr-4 lg:rounded-[1.75rem] lg:bg-cream/70 lg:shadow-[0_8px_30px_-12px_rgb(102_64_30/0.28)]">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-cream/85 px-4 py-2 backdrop-blur lg:hidden">
          <Link to="/family">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <DemoPanel inHeader />
            <LangToggle />
            <Button variant="secondary" size="sm" onClick={() => setContact(true)}>
              <Phone aria-hidden className="size-4" /> <span className="max-[420px]:sr-only">Reach us</span>
            </Button>
          </div>
        </header>
        <FamilySwitcher className="no-print border-b border-line bg-cream/85 px-4 py-2 lg:hidden" />

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl px-4 pt-4 pb-40 outline-none sm:px-6 sm:pt-6 lg:px-10 lg:pt-9 lg:pb-16">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Family"
        className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-cream pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {TABS.map((n) => {
          const active = n.to === "/family/more" ? MORE_PATHS.some((p) => pathname.startsWith(p)) : n.end ? pathname === n.to : pathname.startsWith(n.to);
          return (
            <Link
              key={n.to}
              to={n.to}
              aria-current={active ? "page" : undefined}
              className={cx("relative flex min-h-15 flex-col items-center justify-center gap-0.5 text-2xs font-semibold", active ? "text-plum" : "text-mauve")}
            >
              <span className={cx("grid h-7 w-12 place-items-center rounded-full", active && "bg-amber-tint")}>
                <n.icon aria-hidden className="size-5" />
              </span>
              {n.label === "Care items" ? "Care" : n.label}
              <span className="absolute top-1 left-1/2 ml-3">{badge(n.to)}</span>
            </Link>
          );
        })}
      </nav>

      <ContactDialog open={contact} onClose={() => setContact(false)} />
      <DemoPanel className="max-lg:hidden" />
    </div>
  );
}
