import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { ReceiptSlip, StateTrack } from "../../components/care";
import { DayLine, type DayEvent } from "../../components/DayLine";
import { EmergencyCard } from "../../components/EmergencyCard";
import { Avatar, ButtonLink, cx, inputClass, Panel, Segmented } from "../../components/ui";
import { DISCOUNT, EXTRAS, PLAN_ROWS, PLANS } from "../../data/plans";
import { ITEMS, VISITS } from "../../data/seed";
import type { Cycle, PlanId } from "../../data/types";
import { CITIES, type CityId, taka, usd } from "../../lib/format";
import { useStore } from "../../state/store";

const HERO_EVENTS: DayEvent[] = [
  { at: "07:52", label: "Amma gives her morning missed call", kind: "check" },
  { at: "11:00", label: "Rumana, her care manager, visits", kind: "task" },
  { at: "15:10", label: "The visit report reaches you", kind: "task" },
];

const WRAP = "mx-auto max-w-6xl px-4 sm:px-6";

function Hero() {
  const { state, set, now } = useStore();
  return (
    <section className={`${WRAP} grid grid-cols-1 items-center gap-8 py-8 sm:py-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12 lg:py-16`}>
      <div>
        <h1 tabIndex={-1} className="display text-3xl sm:text-4xl lg:text-5xl">
          Someone in Dhaka who knows your parents, and tells you the truth.
        </h1>
        <p className="mt-5 max-w-[52ch] text-lg">
          You live far away. A named care manager visits your mother, your father or both, handles medicines, tests and repairs, and sends you proof.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <ButtonLink to="/book" size="lg" className="sm:whitespace-nowrap">
            Book a joining assessment
          </ButtonLink>
          <ButtonLink to="/family" size="lg" variant="secondary" className="sm:whitespace-nowrap">
            Look inside the family app
          </ButtonLink>
        </div>
        <p className="mt-3 text-sm text-mauve">US$49 once to join, then from US$59 a month. Cancel any time.</p>
        <p className="mt-6 text-sm text-mauve">
          <span lang="bn" className="font-semibold text-ink">
            সঙ্গে আছি
          </span>{" "}
          (shongeachi) means "I am with you".
        </p>
      </div>

      <Panel as="div" className="p-4 shadow-float sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="display text-xl">Their day, wherever you are</h2>
          <label className="flex items-center gap-2 text-sm font-semibold">
            You live in
            <select className={cx(inputClass, "!min-h-10 !w-auto !text-sm")} value={state.city} onChange={(e) => set({ city: e.target.value as CityId })}>
              {CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <DayLine city={state.city} now={now} events={HERO_EVENTS} />
      </Panel>
    </section>
  );
}

function WhatYouPayFor() {
  const visit = VISITS.find((v) => v.id === "v-dec02")!;
  const grab = ITEMS.find((i) => i.id === "grab-bar")!;
  const geyser = ITEMS.find((i) => i.id === "geyser")!;

  const rows = [
    {
      title: "A person who knows them",
      body: "One care manager visits and a second one knows your parents too, so cover is never a stranger. Every visit keeps at least half an hour for unhurried talk. A companion phones every week.",
      art: (
        <Panel as="div" className="p-5">
          <div className="flex items-center gap-3">
            <Avatar name="Rumana Akter" tone="amber" />
            <p className="text-sm">
              <span className="block font-bold">Rumana Akter, care manager</span>
              <span className="text-mauve">After Wednesday's visit</span>
            </p>
          </div>
          <p className="mt-3 font-voice text-lg leading-relaxed">{visit.words!.text}</p>
        </Panel>
      ),
    },
    {
      title: "Nothing quietly forgotten",
      body: "A prescription, a repair or a request becomes an item with one owner and a due date. If it slips, you see it without having to ask. Your parent is told what is being bought and can say no.",
      art: (
        <Panel as="div" className="p-5">
          <p className="font-bold">{grab.title}</p>
          <p className="mb-4 text-sm text-mauve">Found on a visit, approved by the family, paid and booked. Next comes the fitting.</p>
          <StateTrack item={{ ...grab, state: "arranged" }} />
        </Panel>
      ),
    },
    {
      title: "Proof instead of promises",
      body: `Above your spending limit we wait for your approval. You see the vendor's price and our fee as two separate numbers, then the receipt. Here the vendor was paid ${taka(geyser.vendorCost)} and our fee was ${taka(geyser.fee)}.`,
      art: (
        <div className="mx-auto w-full max-w-sm">
          <ReceiptSlip receipt={geyser.receipt!} />
        </div>
      ),
    },
  ];

  return (
    <section id="paying" aria-labelledby="paying-h" className="scroll-mt-16 border-y border-line bg-white py-12 lg:py-20">
      <div className={WRAP}>
        <h2 id="paying-h" className="display max-w-xl text-3xl">
          What you are paying for
        </h2>
        <div className="mt-8 space-y-12 lg:mt-12 lg:space-y-16">
          {rows.map((r) => (
            <div key={r.title} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-16">
              <div>
                <h3 className="display text-2xl lg:pt-8">{r.title}</h3>
                <p className="mt-2 max-w-[54ch]">{r.body}</p>
              </div>
              <div className="rounded-panel bg-sand p-4 sm:p-8">{r.art}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ForParents() {
  const levels = [
    ["1", "Does nothing", "Visits and a call from a person"],
    ["2", "Gives a missed call each morning", "Costs them nothing"],
    ["3", "Presses a key when asked", "An automated call in Bangla. Coming later"],
    ["4", "Uses a smartphone with help", "WhatsApp or imo video calls"],
    ["5", "Manages alone", "Whatever they already like"],
  ];
  return (
    <section id="parents" aria-labelledby="parents-h" className="on-dark scroll-mt-16 bg-plum py-12 text-white lg:py-20">
      <div className={WRAP}>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <h2 id="parents-h" className="display text-3xl">
              Your parents don't have to learn anything
            </h2>
            <p className="mt-3 max-w-[54ch] text-white/85">
              No app, no password, no reading. They choose how much they want to do, can change their mind, and get the same care either way.
            </p>
            <ol className="mt-6 border-t border-white/25">
              {levels.map(([n, does, how]) => (
                <li key={n} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 border-b border-white/25 py-3">
                  <span className="tnum display text-2xl text-amber-light">
                    <span className="sr-only">Level </span>
                    {n}
                  </span>
                  <span>
                    <span className="block font-semibold">{does}</span>
                    <span className="block text-sm text-white/75">{how}</span>
                  </span>
                </li>
              ))}
            </ol>
            <h3 className="display mt-8 text-xl">They stay in charge</h3>
            <p className="mt-2 max-w-[54ch] text-white/85">
              Nothing starts without their consent, given aloud in Bangla. They can refuse any visit, keep subjects private from you, and call our office without the care manager knowing.
            </p>
          </div>
          <div>
            <h3 className="display text-xl">The card by their door</h3>
            <p className="mt-1 mb-4 text-sm text-white/80">Allergies, medicines and who to call, readable by any neighbour or doctor.</p>
            <div className="pointer-events-none select-none" inert>
              <EmergencyCard elder="amma" version={1} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Plans() {
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [mobilePlan, setMobilePlan] = useState<PlanId>("pashe");
  const price = (p: number) => usd(Math.round(p * (1 - DISCOUNT[cycle]) * 100) / 100);
  const shown = PLANS.find((p) => p.id === mobilePlan)!;

  return (
    <section id="plans" aria-labelledby="plans-h" className="scroll-mt-16 py-12 lg:py-20">
      <div className={WRAP}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="plans-h" className="display text-3xl">
              Plans
            </h2>
            <p className="mt-1 max-w-[56ch] text-sm text-mauve">
              Per month for one parent. A second parent in the same home adds 35%. Prices are provisional while we test the service.
            </p>
          </div>
          <Segmented
            label="How often you pay"
            value={cycle}
            onChange={setCycle}
            options={[
              { value: "monthly", label: "Monthly" },
              { value: "quarterly", label: "Quarterly, 3% off" },
              { value: "yearly", label: "Yearly, 5% off" },
            ]}
          />
        </div>

        {/* Phones: one plan at a time, so nothing has to be scrolled sideways. */}
        <div className="mt-6 md:hidden">
          <Segmented
            label="Choose a plan to read"
            className="[&_div]:flex [&_div]:w-full [&_label]:flex-1 [&_label]:justify-center"
            value={mobilePlan}
            onChange={setMobilePlan}
            options={PLANS.map((p) => ({ value: p.id, label: p.name }))}
          />
          <Panel as="div" className="mt-3 p-4">
            <p className="text-sm text-mauve">
              <span lang="bn">{shown.bangla}</span>, "{shown.meaning}". {shown.forWhom}.
            </p>
            <p className="tnum display mt-1 text-4xl">
              {price(shown.price)} <span className="text-base font-normal">a month</span>
            </p>
            <dl className="mt-3 divide-y divide-line border-t border-line">
              {PLAN_ROWS.map((row) => (
                <div key={row.label} className="flex justify-between gap-4 py-2 text-sm">
                  <dt className="text-mauve">{row.label}</dt>
                  <dd className="text-right font-semibold">{row.get(shown)}</dd>
                </div>
              ))}
            </dl>
            <ButtonLink to={`/book?plan=${shown.id}&cycle=${cycle}`} className="mt-3 w-full" size="lg">
              Start with {shown.name}
            </ButtonLink>
          </Panel>
        </div>

        <div className="mt-8 hidden overflow-hidden rounded-panel border border-line bg-white md:block">
          <table className="w-full table-fixed text-left text-sm">
            <thead>
              <tr className="align-bottom">
                <td className="w-1/4 p-4">
                  <span className="sr-only">Feature</span>
                </td>
                {PLANS.map((p) => (
                  <th key={p.id} scope="col" className={cx("p-4 align-top font-normal", p.id === "pashe" && "bg-plum-tint")}>
                    <span className="display block text-2xl">
                      {p.name} <span lang="bn" className="text-base text-mauve">{p.bangla}</span>
                    </span>
                    <span className="block text-xs text-mauve">"{p.meaning}"</span>
                    <span className="tnum display mt-2 block text-3xl">{price(p.price)}</span>
                    <span className="block min-h-10 text-sm">{p.forWhom}</span>
                    {p.id === "pashe" && <span className="block text-xs font-bold text-plum">Where we suggest starting</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PLAN_ROWS.map((row) => (
                <tr key={row.label} className="border-t border-line align-top">
                  <th scope="row" className="p-4 py-3 font-semibold">
                    {row.label}
                  </th>
                  {PLANS.map((p) => (
                    <td key={p.id} className={cx("p-4 py-3", p.id === "pashe" && "bg-plum-tint")}>
                      {row.get(p)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-line">
                <td className="p-4" />
                {PLANS.map((p) => (
                  <td key={p.id} className={cx("p-4", p.id === "pashe" && "bg-plum-tint")}>
                    <ButtonLink to={`/book?plan=${p.id}&cycle=${cycle}`} variant={p.id === "pashe" ? "primary" : "secondary"} className="w-full">
                      Start with {p.name}
                    </ButtonLink>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <h3 className="display mt-10 text-xl">One-time and extra charges</h3>
        <dl className="mt-3 grid grid-cols-1 gap-x-10 md:grid-cols-2">
          {EXTRAS.map((x) => (
            <div key={x.item} className="flex justify-between gap-4 border-t border-line-strong/40 py-3">
              <dt>
                <span className="block font-semibold">{x.item}</span>
                <span className="block text-sm text-mauve">{x.includes}</span>
              </dt>
              <dd className="tnum shrink-0 text-right font-bold">{x.price}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-mauve">Medicine, repairs and transport for your parents are charged at cost, with receipts.</p>
      </div>
    </section>
  );
}

function Limits() {
  const dont = [
    "Run an ambulance or promise emergency rescue",
    "Give medical treatment or diagnose",
    "Provide a round-the-clock caregiver",
    "Hold your money in a wallet or balance",
    "Keep PINs, one-time codes or bank cards",
    "Accept a parent with advanced dementia, for now",
  ];
  const doing = [
    "Check ID and references, and police records where we can get them",
    "Log every task, and show receipts for all spending",
    "Make sure two of our people know each parent",
    "Ask your parents each month how they are, separately from you",
    "Never sell them anything or take a hidden commission",
    "Visit again within 48 hours and credit you if we miss",
  ];
  const standards = [
    ["Ordinary message, 8 am to 10 pm Dhaka", "Reply within 2 hours"],
    ["Urgent call, any hour", "A person answers. We aim for 5 minutes"],
    ["Visit report", "Within 24 hours"],
    ["Serious concern", "You hear within 1 hour of us knowing"],
    ["Complaint", "Acknowledged the same day, resolved or explained in 5"],
  ];
  return (
    <section id="limits" aria-labelledby="limits-h" className="scroll-mt-16 border-t border-line bg-white py-12 lg:py-20">
      <div className={WRAP}>
        <h2 id="limits-h" className="display max-w-2xl text-3xl">
          Said before you pay, not after
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-12">
          <div>
            <h3 className="display text-xl">We don't</h3>
            <ul className="mt-2">
              {dont.map((d) => (
                <li key={d} className="flex gap-3 border-t border-line py-2.5">
                  <X aria-hidden className="mt-1 size-4 shrink-0 text-rose" strokeWidth={3} /> {d}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="display text-xl">We do</h3>
            <ul className="mt-2">
              {doing.map((d) => (
                <li key={d} className="flex gap-3 border-t border-line py-2.5">
                  <Check aria-hidden className="mt-1 size-4 shrink-0 text-leaf" strokeWidth={3} /> {d}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <h3 className="display mt-10 text-xl">How fast we answer</h3>
        <dl className="mt-3 max-w-3xl">
          {standards.map(([event, standard]) => (
            <div key={event} className="grid grid-cols-1 gap-1 border-t border-line py-3 sm:grid-cols-2">
              <dt className="font-semibold">{event}</dt>
              <dd>{standard}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Questions() {
  const faq: [string, string][] = [
    ["What if my mother says no?", "Then we don't visit. Nothing starts without her consent. We often begin with one useful task, such as a repair, so she can meet us without committing to anything. We never push."],
    ["My parents only have a basic phone.", "That is enough. Everything essential works with a phone that can make a call, or with no phone at all, through visits."],
    ["What happens in a medical emergency?", "We follow the plan agreed when you joined: ambulance, then you and a neighbour, then the hospital if one of us can get there. We are not an ambulance service and can't promise a response time on the ground."],
    ["Who decides about treatment and pays a hospital deposit?", "You, or a local relative you name when you join. We write down both before there is an emergency, because we can't do either for you."],
    ["Can my brothers and sisters see the same thing?", "Yes. One family account, one payer, and you choose who can only look and who can approve."],
    ["Will I be locked in?", "No. Cancel any time; it takes effect at the end of the paid month. If your parent dies, billing stops that day and unused money is returned."],
  ];
  return (
    <section id="questions" aria-labelledby="questions-h" className="scroll-mt-16 py-12 lg:py-20">
      <div className={`${WRAP} grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]`}>
        <h2 id="questions-h" className="display text-3xl">
          Before you decide
        </h2>
        <div className="border-t border-line-strong/40">
          {faq.map(([q, a]) => (
            <details key={q} className="group border-b border-line-strong/40">
              <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden className="text-2xl leading-none text-plum group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="max-w-[62ch] pb-4">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Close() {
  return (
    <section className={`${WRAP} pb-14`}>
      <div className="rounded-panel bg-amber-pale p-6 sm:p-10">
        <h2 className="display max-w-2xl text-3xl">Start with one visit to your parents</h2>
        <p className="mt-2 max-w-[58ch]">
          The joining assessment is US$49: a conversation, their consent, a home safety check, a medical file and an emergency sheet. If they would rather not go on, that is their call.
        </p>
        <ButtonLink to="/book" size="lg" className="mt-5">
          Book a joining assessment
        </ButtonLink>
      </div>
    </section>
  );
}

export function Landing() {
  const location = useLocation();

  useEffect(() => {
    const id = (location.state as { section?: string } | null)?.section;
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [location]);

  return (
    <>
      <Hero />
      <WhatYouPayFor />
      <ForParents />
      <Plans />
      <Limits />
      <Questions />
      <Close />
    </>
  );
}
