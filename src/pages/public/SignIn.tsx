/*
  Sign in: a password, or a one-time link sent by email (no password needed).
  Owners and staff confirm a password sign-in with a code sent to their email (FR-09).
  The server decides what the account may see.
*/
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, ButtonLink, Field, inputClass, Panel, Segmented } from "../../components/ui";
import { FAMILY_ROLES, type Role } from "../../data/rules";
import { api, useStore } from "../../state/store";

export const homeFor = (role: Role) => (FAMILY_ROLES.includes(role) ? "/family" : role === "carer" ? "/care" : role === "desk" ? "/desk" : "/office");
/** Where each role changes their name, username and password. */
export const accountFor = (role: Role) => (FAMILY_ROLES.includes(role) ? "/family/account" : role === "carer" ? "/care/profile" : "/account");

type Method = "password" | "link";

function Problem({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-sm font-semibold text-rose">
      {text}
    </p>
  );
}

export function SignIn() {
  const navigate = useNavigate();
  const { signInWith, demo } = useStore();
  const [method, setMethod] = useState<Method>("password");
  const [step, setStep] = useState<"start" | "code" | "sent">("start");
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [demoLink, setDemoLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await work();
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  };

  const withPassword = (e: FormEvent) => {
    e.preventDefault();
    if (!contact.trim()) return setError("Enter your email or username.");
    if (!password) return setError("Enter your password.");
    void run(async () => {
      const answer = await signInWith("/auth/password", { contact: contact.trim(), password });
      if (answer.user) return void navigate(homeFor(answer.user.role));
      setDemoCode(answer.demoCode ?? "");
      setCode("");
      setStep("code");
    });
  };

  const withCode = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6,10}$/.test(code)) return setError("Type the code from the email: only its numbers.");
    void run(async () => {
      const answer = await signInWith("/auth/verify", { contact: contact.trim(), code });
      if (answer.user) navigate(homeFor(answer.user.role));
    });
  };

  const askLink = (e: FormEvent) => {
    e.preventDefault();
    if (!contact.trim()) return setError("Enter your email or username.");
    void run(async () => {
      const answer = await api<{ demoLink?: string }>("/auth/link", { contact: contact.trim() });
      setDemoLink(answer.demoLink ?? "");
      setStep("sent");
    });
  };

  const again = () => {
    setStep("start");
    setError("");
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <h1 tabIndex={-1} className="display mb-4 text-3xl">
        Sign in
      </h1>
      <Panel as="div" className="p-5 sm:p-6">
        {step === "start" && (
          <>
            <Segmented
              label="How to sign in"
              className="mb-4"
              value={method}
              onChange={(m) => {
                setMethod(m);
                setError("");
              }}
              options={[
                { value: "password", label: "Password" },
                { value: "link", label: "Email me a link" },
              ]}
            />
            {method === "password" ? (
              <form key="password" onSubmit={withPassword} noValidate className="space-y-4">
                <Field label="Email or username">
                  {(id) => <input id={id} autoComplete="username" className={inputClass} value={contact} onChange={(e) => setContact(e.target.value)} />}
                </Field>
                <Field label="Password">
                  {(id) => (
                    <div className="flex gap-2">
                      <input
                        id={id}
                        type={show ? "text" : "password"}
                        autoComplete="current-password"
                        className={inputClass}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <Button variant="secondary" onClick={() => setShow(!show)} aria-pressed={show}>
                        {show ? "Hide" : "Show"}
                      </Button>
                    </div>
                  )}
                </Field>
                <Problem text={error} />
                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                  Sign in
                </Button>
                <p className="text-sm text-mauve">
                  Forgot your password? Use <strong>Email me a link</strong> above, then set a new one.
                </p>
              </form>
            ) : (
              <form key="link" onSubmit={askLink} noValidate className="space-y-4">
                <Field label="Email or username" hint="We email you a link that signs you in once. There is no password to type.">
                  {(id, hint) => (
                    <input
                      id={id}
                      aria-describedby={hint}
                      autoComplete="username"
                      className={inputClass}
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                    />
                  )}
                </Field>
                <Problem text={error} />
                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                  Email me a sign-in link
                </Button>
              </form>
            )}
          </>
        )}

        {step === "code" && (
          <form key="code" onSubmit={withCode} noValidate className="space-y-4">
            <p className="text-sm">Your password is right. To keep your family's information safe, we also sent a code to your email.</p>
            {demoCode && (
              <p className="rounded-control bg-amber-tint px-3 py-2 text-sm">
                Demo account: no email is sent. Your code is{" "}
                <strong translate="no" className="tnum tracking-widest">
                  {demoCode}
                </strong>
              </p>
            )}
            <Field label="Code from the email" hint="Use it within 10 minutes.">
              {(id, hint) => (
                <input
                  id={id}
                  aria-describedby={hint}
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={10}
                  className={`${inputClass} tnum tracking-[0.35em]`}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              )}
            </Field>
            <Problem text={error} />
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              Sign in
            </Button>
            <Button variant="quiet" onClick={again}>
              Start again
            </Button>
          </form>
        )}

        {step === "sent" && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">Check your email</h2>
            <p className="text-sm">If there is an account for what you typed, we sent it a sign-in link. It works once, for 15 minutes.</p>
            {demoLink && (
              <p className="rounded-control bg-amber-tint px-3 py-2 text-sm">
                Demo account: no email is sent.{" "}
                <a href={demoLink} className="font-semibold text-plum underline underline-offset-4">
                  Open the sign-in link
                </a>
              </p>
            )}
            <Button variant="quiet" onClick={again}>
              Use a different email
            </Button>
          </div>
        )}
      </Panel>
      <p className="mt-3 text-sm text-mauve">
        Parents: open your own screen with the code your family gave you.{" "}
        <Link to="/parents" className="font-semibold text-plum underline">
          Parents' screen
        </Link>
      </p>
      {demo && (
        <div className="mt-4 rounded-control border border-line p-3 text-sm text-mauve">
          <p>
            Test accounts: <strong>user@test.com</strong> (family) and <strong>companion@test.com</strong> (companion). Password for every sample and test
            account: <strong translate="no">Shongeachi@2026</strong>
          </p>
          <p className="mt-1">Sample accounts: nadia, tanvir, shirin, farhan, rumana, shahana, imran, nasrin or admin, each at example.com.</p>
        </div>
      )}
    </div>
  );
}

/** The page a sign-in link opens. The code after /link/ is sent once, then the person is signed in. */
/** Where an access token from Supabase waits, between arriving in the address and being sent. */
export const SUPABASE_TOKEN = "shongeachi-supabase-token";

/**
 * A sign-in link that went through Supabase's own page comes back as "#access_token=…&type=magiclink",
 * which is not a page. The token is put aside and the address becomes the sign-in link page, so the
 * token never stays in the address bar or the history. Called once, before the router starts.
 */
export function takeSupabaseRedirect() {
  const hash = window.location.hash;
  if (!/^#(access_token|error)=/.test(hash)) return;
  const params = new URLSearchParams(hash.slice(1));
  const token = params.get("access_token");
  if (token) sessionStorage.setItem(SUPABASE_TOKEN, token);
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/signin/link/${token ? "supabase" : "expired"}`);
}

export function SignInLink() {
  const { token = "" } = useParams();
  const { signInWith, user, state } = useStore();
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    // A link that came back through Supabase's own page: its access token was put aside on arrival (main.tsx).
    const fromSupabase = token === "supabase" ? sessionStorage.getItem(SUPABASE_TOKEN) : null;
    sessionStorage.removeItem(SUPABASE_TOKEN);
    (fromSupabase ? signInWith("/auth/supabase", { accessToken: fromSupabase }) : signInWith("/auth/link/verify", { token }))
      .then(() => setDone(true))
      .catch((failure: Error) => setError(failure.message));
  }, [signInWith, token]);

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <h1 tabIndex={-1} className="display mb-4 text-3xl">
        {error ? "This link doesn't work" : done ? "You're signed in" : "Signing you in"}
      </h1>
      <Panel as="div" className="space-y-4 p-5 sm:p-6">
        {error ? (
          <>
            <p className="text-sm">{error}</p>
            <ButtonLink to="/signin">Ask for a new link</ButtonLink>
          </>
        ) : done && user ? (
          <>
            <p className="text-sm">{`Welcome, ${user.name}.`}</p>
            {!state.account?.hasPassword && <p className="text-sm">You don't have a password yet. You can keep using email links, or choose one.</p>}
            <div className="flex flex-wrap gap-2">
              <ButtonLink to={homeFor(user.role)}>Continue</ButtonLink>
              <ButtonLink to={accountFor(user.role)} variant="secondary">
                {state.account?.hasPassword ? "Choose a new password" : "Choose a password"}
              </ButtonLink>
            </div>
          </>
        ) : (
          <p role="status" className="text-sm text-mauve">
            One moment.
          </p>
        )}
      </Panel>
    </div>
  );
}
