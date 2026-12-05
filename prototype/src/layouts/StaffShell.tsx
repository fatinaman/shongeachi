/* Header shared by the desk console and the office screens. */
import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { DemoPanel } from "../components/DemoPanel";
import { FamilySwitcher } from "../components/FamilySwitcher";
import { Logo } from "../components/Logo";
import { SignOutButton } from "../components/SignOutButton";
import { cx } from "../components/ui";
import { LangToggle } from "../i18n/LangToggle";

export function StaffShell({ who, status, children }: { who: string; status?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-cream/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link to="/">
            <Logo />
          </Link>
          <nav aria-label="Staff" className="flex gap-1">
            {[
              ["/desk", "Desk"],
              ["/office", "Office"],
            ].map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cx("flex min-h-10 items-center rounded-control px-3 text-sm font-semibold", isActive ? "bg-plum text-cream" : "text-ink hover:bg-sand-deep")
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <FamilySwitcher />
            {status}
            <LangToggle />
            <Link to="/account" className="font-semibold text-plum underline-offset-4 hover:underline" aria-label="Your account">
              {who}
            </Link>
            <SignOutButton />
            <DemoPanel inHeader className="sm:hidden" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-5 pb-24 sm:px-6">{children}</main>
      <DemoPanel className="max-sm:hidden" />
    </div>
  );
}
