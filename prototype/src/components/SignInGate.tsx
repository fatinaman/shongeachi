/* Stands in front of the private screens until someone with the right role has signed in. */
import { useState } from "react";
import { Outlet } from "react-router";
import type { Role } from "../data/rules";
import { LangToggle } from "../i18n/LangToggle";
import { useStore } from "../state/store";
import { Button, ButtonLink, Panel } from "./ui";

export const DEMO_PEOPLE: Record<Role, { id: string; name: string; what: string }> = {
  owner: { id: "nadia", name: "Nadia", what: "daughter in Toronto" },
  member: { id: "tanvir", name: "Tanvir", what: "son in Dubai" },
  viewer: { id: "shirin", name: "Shirin", what: "aunt, can only look" },
  carer: { id: "rumana", name: "Rumana", what: "care manager" },
  desk: { id: "imran", name: "Imran", what: "desk operator" },
  lead: { id: "nasrin", name: "Nasrin", what: "care lead" },
  admin: { id: "admin", name: "Administrator", what: "accounts and audit log" },
};

export function SignInGate({ roles }: { roles: Role[] }) {
  const { user, ready, broken, demo, signInDemo, refresh } = useStore();
  const [busy, setBusy] = useState(false);

  if (user && roles.includes(user.role)) return <Outlet />;

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <div className="mb-3 flex justify-end">
        <LangToggle />
      </div>
      {!ready ? (
        <p role="status" className="text-center text-mauve">
          Loading
        </p>
      ) : (
        <Panel as="div" className="p-5 sm:p-6">
          <h1 tabIndex={-1} className="display text-2xl">
            {broken ? "No connection" : "Please sign in"}
          </h1>
          {broken ? (
            <>
              <p className="mt-2 text-sm">{broken}</p>
              <Button className="mt-4" onClick={() => void refresh()}>
                Try again
              </Button>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm">{user ? "This screen is for a different account." : "This screen holds private information."}</p>
              {demo && (
                <div className="mt-4 grid gap-2">
                  <p className="text-xs text-mauve">Prototype shortcut, sample accounts:</p>
                  {roles.map((role) => {
                    const person = DEMO_PEOPLE[role];
                    return (
                      <Button
                        key={role}
                        variant={role === roles[0] ? "primary" : "secondary"}
                        disabled={busy}
                        onClick={() => {
                          setBusy(true);
                          void signInDemo(person.id).finally(() => setBusy(false));
                        }}
                      >
                        {`Continue as ${person.name}, ${person.what}`}
                      </Button>
                    );
                  })}
                </div>
              )}
              <ButtonLink to="/signin" variant="quiet" className="mt-3">
                Sign in with a one-time code
              </ButtonLink>
            </>
          )}
        </Panel>
      )}
    </main>
  );
}
