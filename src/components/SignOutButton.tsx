/*
  Sign out for the staff screens (care manager, desk, office), which are often on shared phones.
  Ends the session on the server, then goes to the sign-in page. On narrow screens only the icon
  shows; the label stays for screen readers.
*/
import { LogOut } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { translate } from "../i18n/translate";
import { useStore } from "../state/store";
import { cx } from "./ui";

export function SignOutButton({ className }: { className?: string }) {
  const { state, set, signOut } = useStore();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const unsent = state.queue.filter((q) => !q.sent).length;

  async function leave() {
    // Records saved offline wait in this browser. Whoever signs in next would send them under their name.
    if (unsent && !window.confirm(translate("Some records saved offline have not been sent. Signing out deletes them from this phone. Sign out anyway?"))) return;
    setBusy(true);
    if (unsent) set({ queue: [] });
    await signOut();
    setBusy(false);
    navigate("/signin");
  }

  return (
    <button
      type="button"
      onClick={() => void leave()}
      disabled={busy}
      title="Sign out"
      className={cx("flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-semibold text-plum hover:bg-sand-deep disabled:opacity-60", className)}
    >
      <LogOut aria-hidden className="size-4" />
      <span className="max-sm:sr-only">Sign out</span>
    </button>
  );
}
