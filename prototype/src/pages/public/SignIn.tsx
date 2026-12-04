import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Button, Field, inputClass, Panel } from "../../components/ui";
import { FAMILY_ROLES, type Role } from "../../data/rules";
import { api, useStore } from "../../state/store";

const homeFor = (role: Role) => (FAMILY_ROLES.includes(role) ? "/family" : role === "carer" ? "/care" : role === "desk" ? "/desk" : "/office");

/** Everyone signs in with a one-time code. The server decides what the account may see. */
export function SignIn() {
  const navigate = useNavigate();
  const { verify: signIn, demo } = useStore();
  const [shown, setShown] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [contact, setContact] = useState("nadia@example.com");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!contact.trim()) return setError("Enter the email or phone number on your account.");
    setError("");
    setBusy(true);
    try {
      const answer = await api<{ demoCode?: string }>("/auth/request", { contact: contact.trim() });
      setShown(answer.demoCode ?? "");
      setCode("");
      setStep(2);
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError("The code has 6 digits.");
    setBusy(true);
    try {
      const user = await signIn(contact.trim(), code);
      navigate(homeFor(user.role));
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <h1 tabIndex={-1} className="display mb-4 text-3xl">
        Sign in
      </h1>
      <Panel as="div" className="p-5 sm:p-6">
        {step === 1 ? (
          <form key="contact" onSubmit={sendCode} noValidate className="space-y-4">
            <Field label="Email or phone number" hint="We send a one-time code. There is no password to remember.">
              {(id, hint) => <input id={id} aria-describedby={hint} autoComplete="username" className={inputClass} value={contact} onChange={(e) => setContact(e.target.value)} />}
            </Field>
            {error && (
              <p role="alert" className="text-sm font-semibold text-rose">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              Send me a code
            </Button>
          </form>
        ) : (
          <form key="code" onSubmit={verify} noValidate className="space-y-4">
            {shown && (
              <p className="rounded-control bg-amber-tint px-3 py-2 text-sm">
                Prototype: no message is sent. Your code is <strong translate="no" className="tnum tracking-widest">
                  {shown}
                </strong>
              </p>
            )}
            <Field label="6-digit code" hint="If there is an account for what you typed, a code was made. It lasts 10 minutes.">
              {(id, hint) => (
                <input
                  id={id}
                  aria-describedby={hint}
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className={`${inputClass} tnum tracking-[0.35em]`}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              )}
            </Field>
            {error && (
              <p role="alert" className="text-sm font-semibold text-rose">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              Sign in
            </Button>
            <Button variant="quiet" onClick={() => setStep(1)}>
              Use a different email or number
            </Button>
          </form>
        )}
      </Panel>
      <p className="mt-3 text-sm text-mauve">Your parents never need to sign in to anything.</p>
      {demo && <p className="mt-1 text-sm text-mauve">Test accounts: user@test.com (family) and companion@test.com (care manager).</p>}
      {demo && <p className="mt-1 text-sm text-mauve">Sample accounts: nadia, tanvir, shirin, rumana, imran, nasrin or admin, each at example.com.</p>}
    </div>
  );
}
