import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { DayLine, type DayEvent } from "../../components/DayLine";
import { Avatar, ButtonLink, PageHeader, Panel, PanelHeader, ToneDot, type Tone } from "../../components/ui";
import { PLANS } from "../../data/plans";
import { ELDERS, PEOPLE, TODAY, VISITS } from "../../data/seed";
import { atDhaka, cityById, dayLong, daysBetween, taka, time, weekday } from "../../lib/format";
import { needsApproval, overdueItems, useStore } from "../../state/store";
import { MissedAlert, MorningStatus } from "./morning";

export function hoursUsedThisMonth(items: { hours: number; state: string; due: string }[]) {
  return items.filter((i) => i.due.startsWith(TODAY.slice(0, 7)) && (i.state === "done" || i.state === "verified")).reduce((sum, i) => sum + i.hours, 0);
}

function NeedRow({ to, tone, title, detail, end }: { to: string; tone: Tone; title: string; detail: string; end?: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 px-4 py-2.5 hover:bg-sand/70 sm:px-6 sm:py-3">
        <ToneDot tone={tone} />
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-semibold">{title}</span>
          <span className="block text-sm text-mauve">{detail}</span>
        </span>
        {end && <span className="tnum shrink-0 text-sm font-semibold">{end}</span>}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-mauve max-sm:hidden" />
      </Link>
    </li>
  );
}

/** Before the first visit: what it is for, and what starts after it. */
function FirstVisit() {
  const next = VISITS.find((v) => v.status === "scheduled");
  const parents = `${ELDERS.amma.call} and ${ELDERS.abba.call}`;
  return (
    <Panel className="p-4 sm:p-6">
      <h2 className="display text-xl sm:text-2xl">
        {next ? `First visit: ${dayLong(next.date)}, ${time(atDhaka(next.date, next.time))}` : "Your first visit"}
      </h2>
      <p className="mt-1 max-w-[62ch] text-sm">
        {next
          ? `${next.carer} comes to meet ${parents}. They record their consent, check the home for hazards, and start the emergency card.`
          : `Your care manager will call you to book the first visit with ${parents}.`}
      </p>
      <p className="mt-3 text-sm text-mauve">Morning calls, visit reports and the emergency card start after this visit.</p>
      <ButtonLink to="/family/settings" variant="secondary" className="mt-4">
        Invite your brothers and sisters
      </ButtonLink>
    </Panel>
  );
}

export function Today() {
  const { state, now } = useStore();
  const { tz } = cityById(state.city);
  const approvals = needsApproval(state.items);
  const overdue = overdueItems(state.items);
  const toCheck = state.items.filter((i) => i.state === "done");
  const missed = state.check === "missed" && !state.deskClosed.missed;
  const next = VISITS.filter((v) => v.status === "scheduled").sort((a, b) => a.date.localeCompare(b.date))[0];
  const last = VISITS.find((v) => v.status === "done");
  const plan = PLANS.find((p) => p.id === state.plan)!;
  const used = hoursUsedThisMonth(state.items);
  const visitSent = next?.date === TODAY && state.records.length > 0;
  // A family that has just joined: nothing is watched until the first visit records consent.
  const starting = !VISITS.some((v) => v.status === "done");

  const events: DayEvent[] = [
    ...(starting
      ? []
      : [
          state.check === "received"
            ? { at: "07:52", label: "Amma's morning call", kind: "check" as const }
            : { at: "09:00", label: "Morning call deadline", kind: "pending" as const },
        ]),
    ...(next?.date === TODAY ? [{ at: next.time, label: `${next.carer.split(" ")[0]} visits`, kind: "task" as const }] : []),
  ];

  return (
    <>
      <PageHeader title="Amma and Abba today">
        {weekday(now, undefined, true)} {time(now)} for them, {time(now, tz)} {weekday(now, tz, true)} for you.
      </PageHeader>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6">
        <div className="min-w-0 space-y-4 lg:space-y-6">
          {starting ? <FirstVisit /> : missed ? <MissedAlert /> : <MorningStatus />}

          <Panel>
            <PanelHeader title="Needs you" aside={<span className="text-sm text-mauve">{missed ? "1 open alert" : "No open alerts"}</span>} />
            {approvals.length + overdue.length + toCheck.length === 0 ? (
              <p className="px-4 pb-5 text-sm text-mauve sm:px-6">Nothing is waiting on you. We'll message you when something is.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {overdue.map((i) => (
                  <NeedRow
                    key={i.id}
                    to={`/family/care/${i.id}`}
                    tone="late"
                    title={i.title}
                    detail={`${daysBetween(i.due, TODAY)} days overdue. ${i.owner.split(" ")[0]} is on it.`}
                  />
                ))}
                {approvals.map((i) => (
                  <NeedRow
                    key={i.id}
                    to={`/family/care/${i.id}`}
                    tone="action"
                    title={i.title}
                    detail={`Approve by ${dayLong(i.due)}`}
                    end={taka(i.vendorCost + i.fee)}
                  />
                ))}
                {toCheck.map((i) => (
                  <NeedRow key={i.id} to={`/family/care/${i.id}`} tone="ok" title={i.title} detail="Done. Check it when you can." />
                ))}
              </ul>
            )}
          </Panel>

          <Panel className="p-4 sm:p-6">
            <h2 className="display mb-3 text-lg">Their day and yours</h2>
            <DayLine city={state.city} now={now} events={events} />
          </Panel>

          {last && (
            <Panel>
              <PanelHeader title="Last visit" aside={<span className="text-sm text-mauve">{dayLong(last.date)}</span>} />
              <div className="px-4 pb-5 sm:px-6">
                <p className="text-sm">{last.summary}</p>
                {last.words && (
                  <blockquote className="mt-3 border-l-3 border-amber pl-4">
                    <p className="max-w-[60ch] font-voice text-base leading-relaxed">{last.words.text}</p>
                    <footer className="mt-1 text-sm text-mauve">{last.words.who}</footer>
                  </blockquote>
                )}
                <ButtonLink to={`/family/visits/${last.id}`} variant="secondary" className="mt-4">
                  Read the full report
                </ButtonLink>
              </div>
            </Panel>
          )}
        </div>

        <aside className="space-y-4 lg:space-y-6">
          <Panel className="on-dark !border-plum !bg-plum text-cream">
            <PanelHeader title={visitSent ? "Today's visit" : "Next visit"} />
            <div className="px-4 pb-4 sm:px-6">
              {next ? (
                <>
                  <p className="display text-2xl text-amber-light">{next.date === TODAY ? "Today" : dayLong(next.date)}</p>
                  <p className="text-sm text-plum-tint">
                    {visitSent ? "Visit done. The report is being checked." : `${time(atDhaka(next.date, next.time))} in Dhaka, with ${next.carer}.`}
                  </p>
                </>
              ) : (
                <p className="text-sm text-plum-tint">Your care manager will call you to book the first visit.</p>
              )}
              {ELDERS.amma.nextCompanionCall && <p className="mt-2 text-sm">Next companion call to Amma and Abba: {ELDERS.amma.nextCompanionCall}.</p>}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Your people" />
            <ul className="divide-y divide-line border-t border-line">
              {[PEOPLE.manager, PEOPLE.backup, PEOPLE.caller]
                .filter((p) => p.name)
                .map((p) => (
                  <li key={p.name} className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-4">
                    <Avatar name={p.name} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{p.name}</span>
                      <span className="block text-xs text-mauve">{p.role}</span>
                    </span>
                  </li>
                ))}
            </ul>
            <p className="border-t border-line px-4 py-2 sm:px-6 lg:px-4">
              <Link to="/family/settings" className="inline-flex min-h-10 items-center text-sm font-semibold text-plum underline underline-offset-4">
                Checks we did on them
              </Link>
            </p>
          </Panel>

          <Panel>
            <PanelHeader title="December" />
            <div className="px-4 pb-4 sm:px-6 lg:px-4">
              <p className="text-sm">
                <span className="tnum font-bold">{used}</span> of {plan.hours} flexible hours used on {plan.name}.
              </p>
              <div className="mt-2 flex gap-1" aria-hidden>
                {Array.from({ length: plan.hours * 2 }, (_, i) => (
                  <span key={i} className={`h-2.5 flex-1 rounded-sm ${i < used * 2 ? "bg-plum" : "bg-sand-deep"}`} />
                ))}
              </div>
              <p className="mt-2 text-xs text-mauve">Unused hours end on the last day of the month. We ask before charging for more.</p>
              <ButtonLink to="/family/card" variant="secondary" className="mt-4 w-full">
                Emergency card and plan
              </ButtonLink>
            </div>
          </Panel>
        </aside>
      </div>
    </>
  );
}
