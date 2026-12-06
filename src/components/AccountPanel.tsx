/*
  Your own account: name and username, which anyone may change, and the password.
  The email (and, for staff, the phone number) is changed only by the office.
*/
import { useState, type FormEvent } from "react";
import { FAMILY_ROLES } from "../data/rules";
import { useStore } from "../state/store";
import { Button, Field, inputClass, Panel, PanelHeader } from "./ui";

export function AccountPanel({ note }: { note?: string }) {
  const { user, state, account, toast } = useStore();
  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(state.account?.username ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  if (!user || !state.account) return null;
  const has = state.account.hasPassword;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await account("/account/update", { name, username })) toast("Saved.");
    setBusy(false);
  };
  const change = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await account("/account/password", { current, next })) {
      toast(has ? "Password changed. You're signed out everywhere else." : "Password set. You can sign in with it now.");
      setCurrent("");
      setNext("");
    }
    setBusy(false);
  };

  return (
    <>
      <Panel className="mb-4">
        <PanelHeader title="Name and username" />
        <form onSubmit={(e) => void save(e)} className="grid gap-3 px-4 pb-5 sm:grid-cols-2 sm:px-6">
          <Field label="Full name">
            {(id) => <input id={id} autoComplete="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="Username" hint="You can sign in with this or your email.">
            {(id, hint) => (
              <input
                id={id}
                aria-describedby={hint}
                autoComplete="username"
                className={inputClass}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
              />
            )}
          </Field>
          <div className="sm:col-span-2">
            <p className="text-sm">
              <span className="text-mauve">Email: </span>
              <strong>{state.account.contact}</strong>
            </p>
            <p className="mt-1 text-xs text-mauve">
              {note ??
                (FAMILY_ROLES.includes(user.role) ? "To change your email, message the desk." : "Only the office can change your email or phone number.")}
            </p>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy}>
              Save name and username
            </Button>
          </div>
        </form>
      </Panel>

      <Panel className="mb-4">
        <PanelHeader title={has ? "Change your password" : "Choose a password"} />
        <form onSubmit={(e) => void change(e)} className="grid gap-3 px-4 pb-5 sm:grid-cols-2 sm:px-6">
          {has && (
            <Field label="Current password" hint="Not needed for 15 minutes after you sign in with an email link.">
              {(id, hint) => (
                <input
                  id={id}
                  aria-describedby={hint}
                  type="password"
                  autoComplete="current-password"
                  className={inputClass}
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
              )}
            </Field>
          )}
          <Field label="New password" hint="At least 8 characters. A few words you will remember work well.">
            {(id, hint) => (
              <input
                id={id}
                aria-describedby={hint}
                type="password"
                autoComplete="new-password"
                className={inputClass}
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            )}
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy || !next}>
              {has ? "Change password" : "Set password"}
            </Button>
          </div>
        </form>
      </Panel>
    </>
  );
}
