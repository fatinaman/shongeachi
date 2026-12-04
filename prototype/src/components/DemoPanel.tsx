/*
  Prototype controls. Not part of the product: they let a reviewer switch
  between the different people's screens and force situations such as a missed call.
*/
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import type { CheckState } from "../data/types";
import { api, useStore } from "../state/store";
import { Button, cx, Dialog } from "./ui";

const CHECKS: { value: CheckState; label: string; hint: string }[] = [
  { value: "received", label: "She called", hint: "9:14 am. Missed call came at 7:52." },
  { value: "waiting", label: "Not yet", hint: "8:20 am. Still before the 9:00 deadline." },
  { value: "missed", label: "No call", hint: "9:46 am. Follow-up is under way." },
  { value: "unknown", label: "Phone service down", hint: "9:30 am. We cannot know, so no alarm." },
];

/** `inHeader` places the trigger in a phone header, where it can't cover any content. */
export function DemoPanel({ raised = false, inHeader = false, className }: { raised?: boolean; inHeader?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const { state, user, demo, setCheck, reset, signInDemo, toast } = useStore();
  const navigate = useNavigate();

  const views = [
    { to: "/", label: "Public website", who: "Someone looking for help", as: "", roles: [] },
    { to: "/family", label: "Family app", who: "Nadia, daughter in Toronto", as: "nadia", roles: ["owner", "member", "viewer"] },
    { to: "/family", label: "Family app, second family", who: "Farhan, son in London", as: "farhan", roles: [], exact: true },
    { to: "/care", label: "Care manager app", who: "Rumana, serving two families", as: "rumana", roles: ["carer"] },
    { to: "/desk", label: "Desk console", who: "Imran, handling alerts", as: "imran", roles: ["desk"] },
    { to: "/office?tab=drafts", label: "Office, care lead", who: "Nasrin, confirming medicines", as: "nasrin", roles: ["lead"] },
    { to: "/office", label: "Office, administrator", who: "Accounts and audit log", as: "admin", roles: ["admin"] },
    { to: "/e", label: "Emergency page", who: "A neighbour who scanned the card", as: "", roles: [] },
  ];

  /** Switching screens also signs in as the person who uses them. */
  const go = async (view: (typeof views)[number]) => {
    setOpen(false);
    const signedIn = "exact" in view ? user?.id === view.as : (view.roles as string[]).includes(user?.role ?? "");
    if (view.as && !signedIn && !(await signInDemo(view.as))) return;
    if (view.to !== "/e") return navigate(view.to);
    try {
      navigate(`/e/${(await api<{ token: string }>("/demo/card")).token}`);
    } catch (error) {
      toast((error as Error).message);
    }
  };

  if (!demo) return null;

  return (
    <div className={cx("no-print", className)}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Prototype controls"
        className={
          inHeader
            ? "grid size-10 shrink-0 place-items-center rounded-control border border-white/30 bg-ink text-white"
            : cx(
                "fixed right-3 z-40 flex size-11 items-center justify-center gap-2 rounded-full border border-white/30 bg-ink text-sm font-semibold text-white shadow-float sm:w-auto sm:px-4",
                raised ? "bottom-20 lg:bottom-4" : "bottom-4",
              )
        }
      >
        <SlidersHorizontal aria-hidden className="size-4" /> {!inHeader && <span className="max-sm:hidden">Demo</span>}
      </button>

      <Dialog open={open} onClose={() => setOpen(false)} title="Prototype controls">
        <p className="text-sm text-mauve">For reviewing the design. These are not part of the product.</p>

        <h3 className="mt-4 mb-1 font-bold">See it as</h3>
        <ul className="divide-y divide-line rounded-control border border-line">
          {views.map((v) => (
            <li key={v.label}>
              <button
                type="button"
                onClick={() => void go(v)}
                className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-left hover:bg-plum-tint"
              >
                <span className="text-sm font-semibold text-plum">{v.label}</span>
                <span className="text-xs text-mauve">{v.who}</span>
              </button>
            </li>
          ))}
        </ul>

        <h3 className="mt-4 mb-1 font-bold">Amma's morning call today</h3>
        <fieldset>
          <legend className="sr-only">Morning call situation</legend>
          {CHECKS.map((c) => (
            <label key={c.value} className="flex cursor-pointer items-start gap-3 rounded-control px-1 py-1.5 hover:bg-plum-tint">
              <input type="radio" name="check" className="mt-1 size-4 accent-plum" checked={state.check === c.value} onChange={() => void setCheck(c.value)} />
              <span>
                <span className="block text-sm font-semibold">{c.label}</span>
                <span className="block text-xs text-mauve">{c.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <Button
          variant="secondary"
          className="mt-4 w-full"
          onClick={() => {
            void reset();
            setOpen(false);
          }}
        >
          Reset demo
        </Button>
      </Dialog>
    </div>
  );
}
