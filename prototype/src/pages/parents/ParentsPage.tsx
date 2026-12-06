/** @jsxImportSource react */
// Bangla first with English under it, always both: parents read Bangla, a visitor may not.
/*
  The parents' own screen, for their phone. They type their family's 6-digit code once; the
  phone stays signed in. Then it is only big buttons that call: 999, the ambulance, the
  Shongeachi helpline, their care manager, family, the neighbour. Each one dials at a tap.
  Calling 999 never needs the code.
*/
import { Ambulance, HeartPulse, House, LifeBuoy, Phone, Siren, UserRound, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { telHref } from "../../components/Tel";
import type { ParentScreen } from "../../data/types";
import { api } from "../../state/store";

type Answer = { signedIn: true; screen: ParentScreen } | { signedIn: false; desk?: string };

const ICONS: Record<string, typeof Phone> = {
  "999": Siren,
  ambulance: Ambulance,
  helpline: LifeBuoy,
  manager: UserRound,
  daughter: Users,
  son: Users,
  neighbour: House,
  health: HeartPulse,
};

const COLOURS: Record<string, string> = { "999": "bg-rose text-white", ambulance: "bg-rose/10 text-ink border-2 border-rose", helpline: "bg-plum text-white" };

/** One big button that dials. */
function Call({ c }: { c: ParentScreen["calls"][number] }) {
  const Icon = ICONS[c.id] ?? Phone;
  const colour = COLOURS[c.id] ?? "bg-white text-ink border-2 border-line";
  const light = colour.includes("text-white");
  return (
    <a
      href={telHref(c.number)}
      className={`flex min-h-20 w-full items-center gap-4 rounded-2xl px-4 py-3 shadow-sm active:scale-[0.99] ${colour} ${c.urgent ? "min-h-24" : ""}`}
    >
      <span className={`grid size-12 shrink-0 place-items-center rounded-full ${light ? "bg-white/20" : "bg-sand-deep"}`}>
        <Icon aria-hidden className="size-7" />
      </span>
      <span className="min-w-0 flex-1">
        <span lang="bn" className={`block leading-tight font-bold ${c.urgent ? "text-2xl" : "text-xl"}`}>
          {c.bn}
        </span>
        <span className={`block text-base leading-tight ${light ? "text-white/90" : "text-mauve"}`}>{c.en}</span>
        {c.name && <span className="block truncate text-base font-semibold">{c.name}</span>}
        {!c.urgent && <span className={`tnum block text-sm ${light ? "text-white/85" : "text-mauve"}`}>{c.number}</span>}
      </span>
      <span className={`tnum shrink-0 text-right font-bold ${c.urgent ? "text-3xl" : "text-base"}`}>
        {c.urgent ? c.number : <Phone aria-label={`Call ${c.number}`} className="size-6" />}
      </span>
    </a>
  );
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bn = (n: number | string) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

/** "শুক্রবার, ৪ ডিসেম্বর, দুপুর ২টা": the time as people say it, from a Dhaka date and time. */
function whenBangla(date: string, time: string) {
  const day = new Intl.DateTimeFormat("bn-BD", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  const [h, m] = time.split(":").map(Number);
  const part = h < 5 ? "রাত" : h < 12 ? "সকাল" : h < 16 ? "দুপুর" : h < 18 ? "বিকেল" : h < 20 ? "সন্ধ্যা" : "রাত";
  const hour = h % 12 || 12;
  return `${day}, ${part} ${bn(hour)}টা${m ? ` ${bn(m)} মিনিটে` : ""}`;
}

/** "Friday 4 December, 2:00 pm". */
function whenEnglish(date: string, time: string) {
  const at = new Date(`${date}T${time}:00Z`);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(at);
  const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(at).toLowerCase();
  return `${day}, ${clock}`;
}

function SignInForm({ desk, onIn }: { desk?: string; onIn: (a: Answer) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const digits = code.replace(/\D/g, "");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (digits.length !== 6) return setError("কোডে ৬টি সংখ্যা আছে।|The code has 6 numbers.");
    setBusy(true);
    setError("");
    try {
      onIn(await api<Answer>("/parent/signin", { code: digits }));
    } catch (failure) {
      const message = (failure as Error).message;
      const bangla = message.startsWith("Too many")
        ? "অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন, বা পরিবারকে ফোন করুন।"
        : message.startsWith("That code")
          ? "কোডটি মেলেনি। পরিবারের সাথে মিলিয়ে নিন।"
          : "খোলা গেল না। আবার চেষ্টা করুন।";
      setError(`${bangla}|${message}`);
    }
    setBusy(false);
  };
  const [errorBn, errorEn] = error.split("|");

  return (
    <>
      <header className="px-5 pt-8 pb-4">
        <p className="display text-lg text-plum">Shongeachi</p>
        <h1 lang="bn" tabIndex={-1} className="mt-2 text-3xl leading-tight font-bold">
          মা-বাবার ফোন
        </h1>
        <p className="text-lg text-mauve">For parents</p>
      </header>

      <form onSubmit={submit} noValidate className="space-y-4 px-5">
        <label htmlFor="code" className="block">
          <span lang="bn" className="block text-xl font-bold">
            পরিবারের দেওয়া কোডটি লিখুন
          </span>
          <span className="block text-base text-mauve">Type the code your family gave you</span>
        </label>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="••• •••"
          aria-describedby={error ? "code-error" : undefined}
          className="tnum h-20 w-full rounded-2xl border-3 border-plum/40 bg-white text-center text-4xl font-bold tracking-[0.3em] focus:border-plum focus:outline-none"
          value={code}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d);
            setError("");
          }}
        />
        {error && (
          <p id="code-error" role="alert" className="rounded-xl bg-rose/10 px-4 py-3 text-lg font-semibold text-rose">
            <span lang="bn" className="block">
              {errorBn}
            </span>
            <span className="block text-base">{errorEn}</span>
          </p>
        )}
        <button type="submit" disabled={busy} className="min-h-16 w-full rounded-2xl bg-amber text-2xl font-bold text-ink shadow-sm disabled:opacity-60">
          <span lang="bn">খুলুন</span> <span className="text-lg font-semibold">Open</span>
        </button>
      </form>

      <section className="mt-8 space-y-3 border-t-2 border-line px-5 pt-5">
        <h2 lang="bn" className="text-xl font-bold">
          জরুরি হলে কোড লাগবে না
        </h2>
        <p className="-mt-2 text-base text-mauve">In an emergency, no code needed</p>
        <Call c={{ id: "999", en: "Emergency: ambulance, police, fire", bn: "জরুরি সেবা", number: "999", urgent: true }} />
        {desk && <Call c={{ id: "helpline", en: "Shongeachi helpline, day and night", bn: "সঙ্গে আছি হেল্পলাইন", number: desk }} />}
      </section>
    </>
  );
}

function CallScreen({ screen, onOut }: { screen: ParentScreen; onOut: () => void }) {
  const [urgent, ...rest] = screen.calls;
  const next = screen.nextVisit;
  return (
    <>
      <header className="bg-plum px-5 pt-6 pb-5 text-white">
        <p className="display text-base text-white/80">Shongeachi</p>
        <h1 lang="bn" tabIndex={-1} className="mt-1 text-2xl leading-snug font-bold">
          {screen.elders.map((e) => e.banglaName).join(" ও ")}
        </h1>
        <p className="text-base text-white/85">{screen.elders.map((e) => e.name).join(" and ")}</p>
      </header>

      <div className="space-y-3 px-4 pt-4">
        <p lang="bn" className="text-xl font-bold">
          কাকে ফোন করবেন? চাপ দিন।
        </p>
        <p className="-mt-3 text-base text-mauve">Who to call? Tap to call.</p>
        <Call c={urgent} />
        {rest.map((c) => (
          <Call key={c.id} c={c} />
        ))}
      </div>

      {next && (
        <section className="mx-4 mt-5 rounded-2xl bg-leaf-tint px-4 py-3">
          <h2 lang="bn" className="text-lg font-bold">
            পরের ভিজিট
          </h2>
          <p lang="bn" className="text-xl">
            {whenBangla(next.date, next.time)}
          </p>
          <p className="text-base text-mauve">{`Next visit: ${whenEnglish(next.date, next.time)}, ${next.carer}`}</p>
        </section>
      )}

      <p className="mt-8 px-5 text-center">
        <button
          type="button"
          onClick={() => {
            if (window.confirm("এই ফোন থেকে বের হবেন? আবার খুলতে কোড লাগবে।\nSign out of this phone? You will need the code again.")) onOut();
          }}
          className="min-h-11 text-base text-mauve underline"
        >
          <span lang="bn">এই ফোন থেকে বের হন</span> · Sign out
        </button>
      </p>
    </>
  );
}

export function ParentsPage() {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState("");

  const load = () => {
    setFailed("");
    api<Answer>("/parent")
      .then(setAnswer)
      .catch((error: Error) => setFailed(error.message));
  };
  useEffect(load, []);

  return (
    <main className="mx-auto min-h-dvh max-w-md bg-cream pb-10 text-ink">
      {failed && !answer && (
        <div className="space-y-3 px-5 pt-8">
          <p lang="bn" className="text-2xl font-bold">
            পাতাটি খোলা যায়নি
          </p>
          <p className="text-lg">{`This page could not load: ${failed}`}</p>
          <button type="button" onClick={load} className="min-h-14 w-full rounded-2xl bg-amber text-xl font-bold text-ink">
            <span lang="bn">আবার চেষ্টা করুন</span> <span className="text-base font-semibold">Try again</span>
          </button>
          <p lang="bn" className="pt-2 text-lg font-bold">
            জরুরি হলে এখনই ফোন করুন
          </p>
          <Call c={{ id: "999", en: "Emergency: ambulance, police, fire", bn: "জরুরি সেবা", number: "999", urgent: true }} />
        </div>
      )}
      {!answer && !failed && (
        <p role="status" className="px-5 pt-8 text-xl">
          <span lang="bn">খুলছে…</span> Loading
        </p>
      )}
      {answer && !answer.signedIn && <SignInForm desk={answer.desk} onIn={setAnswer} />}
      {answer?.signedIn && <CallScreen screen={answer.screen} onOut={() => void api<Answer>("/parent/signout", {}).then(setAnswer)} />}
    </main>
  );
}
