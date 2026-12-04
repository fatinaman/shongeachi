import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { Button, ButtonLink, Field, inputClass, Panel } from "../../components/ui";
import { PLANS } from "../../data/plans";
import { CITIES } from "../../lib/format";
import { api } from "../../state/store";

type Errors = Partial<Record<"name" | "email" | "area", string>>;

export function Join() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: "", email: "", city: "Toronto", who: "Both parents", area: "", plan: params.get("plan") ?? "unsure", notes: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");

  const put = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!form.name.trim()) next.name = "Enter your name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) next.email = "Enter an email address like name@example.com.";
    if (!form.area.trim()) next.area = "Enter the area your parents live in.";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      document.querySelector<HTMLElement>(`[data-field="${Object.keys(next)[0]}"]`)?.focus();
      return;
    }
    setBusy(true);
    setFailed("");
    try {
      await api("/leads", form);
      setSent(true);
      window.scrollTo(0, 0);
    } catch (error) {
      setFailed((error as Error).message);
    }
    setBusy(false);
  };

  const error = (key: keyof Errors) =>
    errors[key] && (
      <p role="alert" className="mt-1 text-sm font-semibold text-rose">
        {errors[key]}
      </p>
    );

  if (sent) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-16">
        <h1 tabIndex={-1} className="display text-3xl">
          Request received, {form.name.trim().split(" ")[0]}
        </h1>
        <p className="mt-2">This is a prototype: your request is saved on its server, but nobody will call. In the live service, this is what would happen next.</p>
        <ol className="mt-6 space-y-4">
          {[
            ["We call you", "Within 2 hours between 8 am and 10 pm Dhaka time, to hear what worries you."],
            ["We meet your parents", "A care manager visits, explains everything aloud in Bangla and records their consent. If they say no, nothing starts."],
            ["We write the plan", "Home safety check, medical file, who decides and who pays in an emergency."],
            ["Visits begin", "You get the emergency card, your care manager's name and your first visit date."],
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
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink to="/family" size="lg">
            Look inside the family app
          </ButtonLink>
          <ButtonLink to="/" size="lg" variant="secondary">
            Back to the website
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid grid-cols-1 max-w-5xl gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-12">
      <div>
        <h1 tabIndex={-1} className="display text-3xl">
          Book a joining assessment
        </h1>
        <p className="mt-3 max-w-[46ch]">
          US$49, once. A care manager visits your parents, checks the home and writes up what they need. You pay nothing today.
        </p>
        <p className="mt-3 max-w-[46ch] text-sm text-mauve">
          We are starting in a few Dhaka neighbourhoods. If we can't reach yours properly, we will say so.
        </p>
      </div>

      <Panel as="div" className="p-4 sm:p-6">
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Your name">
            {(id) => (
              <>
                <input id={id} data-field="name" autoComplete="name" aria-invalid={errors.name ? true : undefined} className={inputClass} value={form.name} onChange={put("name")} />
                {error("name")}
              </>
            )}
          </Field>
          <Field label="Email">
            {(id) => (
              <>
                <input id={id} data-field="email" type="email" autoComplete="email" aria-invalid={errors.email ? true : undefined} className={inputClass} value={form.email} onChange={put("email")} />
                {error("email")}
              </>
            )}
          </Field>
          <Field label="Where you live">
            {(id) => (
              <select id={id} className={inputClass} value={form.city} onChange={put("city")}>
                {CITIES.map((c) => (
                  <option key={c.id}>{c.label}</option>
                ))}
                <option>Somewhere else</option>
              </select>
            )}
          </Field>
          <Field label="Who is it for?">
            {(id) => (
              <select id={id} className={inputClass} value={form.who} onChange={put("who")}>
                <option>Both parents</option>
                <option>My mother</option>
                <option>My father</option>
              </select>
            )}
          </Field>
          <Field label="Their area in Dhaka" className="sm:col-span-2">
            {(id) => (
              <>
                <input id={id} data-field="area" placeholder="For example, Mohammadpur" aria-invalid={errors.area ? true : undefined} className={inputClass} value={form.area} onChange={put("area")} />
                {error("area")}
              </>
            )}
          </Field>
          <Field label="Plan you have in mind" className="sm:col-span-2">
            {(id) => (
              <select id={id} className={inputClass} value={form.plan} onChange={put("plan")}>
                <option value="unsure">Not sure yet, help me choose</option>
                {PLANS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}, US${p.price} a month
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="What worries you most? (optional)" className="sm:col-span-2">
            {(id) => <textarea id={id} rows={3} className={`${inputClass} py-2`} value={form.notes} onChange={put("notes")} />}
          </Field>
          <div className="sm:col-span-2">
            {failed && (
              <p role="alert" className="mb-2 text-sm font-semibold text-rose">
                {failed}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              Ask for a call
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
