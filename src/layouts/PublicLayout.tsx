import { LangToggle } from "../i18n/LangToggle";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { DemoPanel } from "../components/DemoPanel";
import { Logo } from "../components/Logo";
import { ButtonLink } from "../components/ui";
import { PEOPLE } from "../data/seed";
import { Tel } from "../components/Tel";
import { useStore } from "../state/store";

// The router uses the URL hash, so in-page sections are passed as navigation state instead of #anchors.
const SECTIONS = [
  { id: "paying", label: "What you get" },
  { id: "parents", label: "For your parents" },
  { id: "plans", label: "Plans" },
  { id: "limits", label: "Limits" },
  { id: "questions", label: "Questions" },
];

function SectionLink({ id, label, className, onClick }: { id: string; label: string; className: string; onClick?: () => void }) {
  return (
    <Link to="/" state={{ section: id }} className={className} onClick={onClick}>
      {label}
    </Link>
  );
}

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { demo } = useStore();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <Link to="/" aria-label="Shongeachi home">
            <Logo />
          </Link>
          <nav aria-label="Sections" className="hidden gap-1 lg:flex">
            {SECTIONS.map((s) => (
              <SectionLink key={s.id} {...s} className="flex min-h-10 items-center rounded-control px-3 text-sm font-semibold hover:bg-plum-tint" />
            ))}
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            <DemoPanel inHeader className="sm:hidden" />
            <LangToggle className="max-[400px]:px-2" />
            <ButtonLink to="/signin" variant="quiet" className="px-2 whitespace-nowrap">
              Sign in
            </ButtonLink>
            {pathname !== "/book" && (
              <ButtonLink to="/book" size="sm" className="whitespace-nowrap max-sm:hidden">
                Book a visit
              </ButtonLink>
            )}
            <button
              type="button"
              className="grid size-10 place-items-center rounded-control hover:bg-plum-tint lg:hidden"
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen(!open)}
            >
              {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav aria-label="Sections" className="border-t border-line px-4 py-2 lg:hidden">
            {SECTIONS.map((s) => (
              <SectionLink key={s.id} {...s} onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-semibold" />
            ))}
            <Link to="/book" onClick={() => setOpen(false)} className="flex min-h-11 items-center text-base font-semibold text-plum">
              Book care for your parents
            </Link>
          </nav>
        )}
      </header>

      <main id="main">
        <Outlet />
      </main>

      <footer className="on-dark bg-plum-deep pb-20 text-white">
        <div className="mx-auto grid grid-cols-1 max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <Logo onDark />
            <p className="font-voice text-lg text-amber-light">Together, a little longer.</p>
            <p className="mt-3 max-w-sm text-sm text-white/80">
              Care coordination in Dhaka for parents whose children live away. Not an emergency, medical or round-the-clock care service.
            </p>
          </div>
          <div className="text-sm">
            <p className="font-bold">Talk to us</p>
            <p className="mt-2 text-white/80">
              Desk: <Tel number={PEOPLE.desk.phone} className="text-white" /> (sample number)
            </p>
            <p className="text-white/80">Replies within 2 hours, 8 am to 10 pm Dhaka time</p>
          </div>
          <div className="text-sm">
            <p className="font-bold">Staff</p>
            <Link to="/apply" className="mt-1 flex min-h-9 items-center text-white/80 underline">
              Become a companion
            </Link>
            <Link to="/care" className="flex min-h-9 items-center text-white/80 underline">
              Care manager app
            </Link>
            <Link to="/desk" className="flex min-h-9 items-center text-white/80 underline">
              Desk console
            </Link>
            <Link to="/office" className="flex min-h-9 items-center text-white/80 underline">
              Office
            </Link>
          </div>
        </div>
        {demo && (
          <p className="border-t border-white/15 px-4 py-3 text-center text-xs text-white/70">
            Demo mode. The sample people, numbers and records are invented. Prescription and receipt photos go to Google to be read.
          </p>
        )}
      </footer>

      <DemoPanel className="max-sm:hidden" />
    </div>
  );
}
