/*
  Apply to be a companion. The applicant tells us who they are and what they have done, and picks
  an interview time. Nothing more happens until the office has met them and checked their ID,
  references and police clearance (server/recruitment.ts).
*/
import { useEffect, useState, type FormEvent } from "react";
import { Choice, FormError, LongText, Section, Text, Ticks, Tick } from "../../components/forms";
import { Button, ButtonLink, cx, Panel } from "../../components/ui";
import { AREAS, AVAILABILITY, EDUCATION, GENDERS, LANGUAGES, LEVELS, SKILLS } from "../../data/companions";
import { dayLong, dhakaStamp, time } from "../../lib/format";
import { api } from "../../state/store";

const blank = {
  name: "",
  nid: "",
  dob: "",
  gender: GENDERS[0] as string,
  phone: "",
  email: "",
  address: "",
  area: AREAS[0].name,
  languages: ["Bangla"] as string[],
  education: EDUCATION[0] as string,
  background: "",
  priorYears: "",
  skills: [] as string[],
  availability: AVAILABILITY[0] as string,
  ref1: { name: "", relation: "", phone: "" },
  ref2: { name: "", relation: "", phone: "" },
  emergency: { name: "", phone: "" },
  why: "",
  agree: false,
};

/** Interview times, grouped by day. */
function Times({ times, value, onChange }: { times: string[]; value: string; onChange: (v: string) => void }) {
  const days = [...new Set(times.map((t) => t.slice(0, 10)))];
  if (!times.length) return <p className="text-sm text-mauve sm:col-span-2">Loading interview times.</p>;
  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-2 text-sm font-semibold">Choose a time (Dhaka time, at our Dhanmondi office)</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {days.map((day) => (
          <div key={day} className="rounded-control border border-line p-2">
            <p className="mb-1 text-sm font-semibold">{dayLong(day)}</p>
            <div className="flex flex-wrap gap-1.5">
              {times
                .filter((t) => t.startsWith(day))
                .map((t) => (
                  <label
                    key={t}
                    className={cx(
                      "flex min-h-10 cursor-pointer items-center rounded-control border px-3 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-plum",
                      value === t ? "border-plum bg-plum text-cream" : "border-line-strong bg-white hover:border-plum",
                    )}
                  >
                    <input type="radio" name="interview" className="sr-only" checked={value === t} onChange={() => onChange(t)} />
                    {time(dhakaStamp(t))}
                  </label>
                ))}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

export function Apply() {
  const [f, setF] = useState(blank);
  const [times, setTimes] = useState<string[]>([]);
  const [interview, setInterview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ ref: string; interview: string } | null>(null);
  const put =
    <K extends keyof typeof blank>(key: K) =>
    (value: (typeof blank)[K]) =>
      setF((old) => ({ ...old, [key]: value }));

  useEffect(() => {
    api<{ times: string[] }>("/apply/times")
      .then((answer) => setTimes(answer.times))
      .catch((failure: Error) => setError(failure.message));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!interview) return setError("Choose a time for your interview.");
    if (!f.agree) return setError("Tick the box to agree to the checks. We can't take an application without them.");
    setBusy(true);
    setError("");
    try {
      const answer = await api<{ ref: string; interview: string }>("/apply", {
        ...f,
        priorYears: f.priorYears === "" ? NaN : Number(f.priorYears),
        references: [f.ref1, f.ref2],
        emergencyContact: f.emergency,
        interview,
      });
      setDone(answer);
      window.scrollTo(0, 0);
    } catch (failure) {
      setError((failure as Error).message);
      // A time someone else took is no longer offered.
      api<{ times: string[] }>("/apply/times").then(
        (answer) => setTimes(answer.times),
        () => {},
      );
    }
    setBusy(false);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-16">
        <h1 tabIndex={-1} className="display text-3xl">
          {`Thank you, ${f.name.trim().split(" ")[0]}`}
        </h1>
        <p className="mt-2">
          {`Your reference is ${done.ref}. Your interview is on ${dayLong(done.interview)} at ${time(dhakaStamp(done.interview))}, Dhaka time, at our Dhanmondi office.`}
        </p>
        <p className="mt-1 text-sm text-mauve">We emailed this to you. This is a prototype: nobody will call, but the office can see your application.</p>
        <ol className="mt-6 space-y-4">
          {[
            ["Interview", "Bring your national ID card and any certificates. We talk about your work and how you would handle a few situations."],
            ["Checks", "We call both your references and ask for your police clearance certificate."],
            ["Decision", "Only when every check is done does the office approve you. We tell you either way."],
            ["Start", "You get your companion account, a tag that shows your experience, and your first families, with a senior companion beside you."],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-4">
              <span className="tnum grid size-9 shrink-0 place-items-center rounded-full bg-plum font-bold text-white">{i + 1}</span>
              <span>
                <span className="block font-bold">{title}</span>
                <span className="block text-sm">{body}</span>
              </span>
            </li>
          ))}
        </ol>
        <ButtonLink to="/" size="lg" variant="secondary" className="mt-8">
          Back to the website
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
      <div>
        <h1 tabIndex={-1} className="display text-3xl">
          Become a companion
        </h1>
        <p className="mt-3 max-w-[46ch]">
          Companions visit older parents in Dhaka whose children live abroad: they check on them, take them to the doctor, sort out medicines and tell the
          family how they are.
        </p>
        <p className="mt-3 max-w-[46ch] text-sm text-mauve">
          It takes about 15 minutes. We ask for your national ID number because every companion is checked before meeting a family.
        </p>
        <h2 className="mt-6 text-lg font-bold">How we grow companions</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {LEVELS.map((l) => (
            <li key={l.id}>
              <strong>{l.label}.</strong> {l.meaning}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-mauve">Your profile also shows how many years you have been with us.</p>
      </div>

      <Panel as="div" className="p-4 sm:p-6">
        <form onSubmit={(e) => void submit(e)} noValidate className="space-y-6">
          <Section title="About you">
            <Text label="Full name, as on your ID" value={f.name} onChange={put("name")} autoComplete="name" />
            <Text label="National ID number" value={f.nid} onChange={put("nid")} inputMode="numeric" hint="10, 13 or 17 digits" />
            <Text label="Date of birth" type="date" value={f.dob} onChange={put("dob")} autoComplete="bday" />
            <Choice label="Gender" value={f.gender} onChange={put("gender")} options={GENDERS} hint="Some parents ask for a woman or a man." />
            <Text label="Mobile number" type="tel" value={f.phone} onChange={put("phone")} autoComplete="tel" />
            <Text label="Email" type="email" value={f.email} onChange={put("email")} autoComplete="email" hint="Your account will use this address." />
            <Text label="Present address" value={f.address} onChange={put("address")} autoComplete="street-address" wide />
            <Choice label="Area" value={f.area} onChange={put("area")} options={[...AREAS.map((a) => a.name), "Other"]} hint="We give you families close by." />
            <Choice label="Hours you can work" value={f.availability} onChange={put("availability")} options={AVAILABILITY} />
            <Ticks label="Languages you speak" options={LANGUAGES} value={f.languages} onChange={put("languages")} />
          </Section>

          <Section title="Your work so far">
            <Choice label="Highest education" value={f.education} onChange={put("education")} options={EDUCATION} />
            <Text
              label="Years of care work"
              type="number"
              inputMode="numeric"
              min="0"
              max="50"
              value={f.priorYears}
              onChange={put("priorYears")}
              hint="Paid or unpaid, including family. 0 is fine."
            />
            <LongText
              label="Your work and experience"
              value={f.background}
              onChange={put("background")}
              hint="Where you have worked, what you did, and anyone you have cared for."
              rows={4}
            />
            <Ticks
              label="What you have done or been trained in"
              options={SKILLS}
              value={f.skills}
              onChange={put("skills")}
              hint="Tick only what you could show us."
            />
            <LongText label="Why do you want to do this work? (optional)" value={f.why} onChange={put("why")} />
          </Section>

          <Section title="Two references" hint="People who know your work: a former employer, a teacher or a doctor. Not family.">
            {(["ref1", "ref2"] as const).map((key, i) => (
              <div key={key} className="grid grid-cols-1 gap-3 rounded-control border border-line p-3 sm:col-span-2 sm:grid-cols-3">
                <p className="text-sm font-semibold sm:col-span-3">{`Reference ${i + 1}`}</p>
                <Text label="Name" value={f[key].name} onChange={(v) => put(key)({ ...f[key], name: v })} />
                <Text label="How they know you" value={f[key].relation} onChange={(v) => put(key)({ ...f[key], relation: v })} />
                <Text label="Phone" type="tel" value={f[key].phone} onChange={(v) => put(key)({ ...f[key], phone: v })} />
              </div>
            ))}
          </Section>

          <Section title="Someone to call in an emergency">
            <Text label="Name and relation" value={f.emergency.name} onChange={(v) => put("emergency")({ ...f.emergency, name: v })} />
            <Text label="Phone" type="tel" value={f.emergency.phone} onChange={(v) => put("emergency")({ ...f.emergency, phone: v })} />
          </Section>

          <Section title="Your interview" hint="About 45 minutes, in person. Sunday to Thursday.">
            <Times times={times} value={interview} onChange={setInterview} />
          </Section>

          <div className="space-y-3 border-t border-line pt-5">
            <Tick
              label="I agree that Shongeachi may check my national ID, call my references and ask for a police clearance certificate."
              checked={f.agree}
              onChange={put("agree")}
            />
            <FormError text={error} />
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              Send my application
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
