import { useState } from "react";
import { Button, Dialog, Note, PageHeader, Panel, PanelHeader, Segmented, Status } from "../../components/ui";
import { DISCOUNT, EXTRAS, PAUSE_FEE, PLANS, SECOND_PARENT, type Plan } from "../../data/plans";
import { TODAY } from "../../data/seed";
import type { Cycle } from "../../data/types";
import { daysBetween, usd } from "../../lib/format";
import { useStore } from "../../state/store";

const PERIOD_START = "2026-12-02";
const RENEWAL = "2027-01-02";
const cents = (n: number) => Math.round(n * 100) / 100;
const monthly = (p: Plan) => cents(p.price * (1 + SECOND_PARENT));
const MONTHS: Record<Cycle, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export function PlanPage() {
  const { state, act, toast } = useStore();
  const plan = PLANS.find((p) => p.id === state.plan)!;
  const [change, setChange] = useState<Plan | null>(null);
  const [dialog, setDialog] = useState<"pause" | "cancel" | null>(null);

  const perCycle = cents(monthly(plan) * MONTHS[state.cycle] * (1 - DISCOUNT[state.cycle]));
  const next = PLANS.find((p) => p.id === state.nextPlan);
  const upgrade = change ? change.price > plan.price : false;
  const share = daysBetween(TODAY, RENEWAL) / daysBetween(PERIOD_START, RENEWAL);
  const proRated = change ? cents((monthly(change) - monthly(plan)) * share) : 0;

  const confirmChange = async () => {
    if (!change) return;
    const to = change;
    const now = upgrade;
    setChange(null);
    if (await act("plan.change", { plan: to.id })) toast(now ? `You are on ${to.name} from today.` : `${to.name} starts on 2 January.`);
  };

  const invoices = [
    // BR-08: the visit we missed on 18 Nov is credited (one of four visits, US$29.75).
    {
      id: "INV-1042",
      date: "2 Dec 2026",
      what: "Pashe, second parent, December",
      amount: usd(cents(monthly(PLANS[1]) - PLANS[1].price / PLANS[1].visits)),
      note: "Includes US$29.75 credit for the visit we missed",
    },
    { id: "INV-0987", date: "2 Nov 2026", what: "Pashe, second parent, November", amount: usd(monthly(PLANS[1])), note: "Vendor bills added at cost" },
    { id: "INV-0911", date: "2 Oct 2026", what: "Joining assessment and first month", amount: usd(cents(49 + monthly(PLANS[1]))), note: "" },
  ];

  return (
    <>
      <PageHeader title="Plan and billing">Billed in advance. Cancel any time. Prices are provisional while we test the service.</PageHeader>

      <div className="space-y-4 lg:space-y-6">
        <Panel className="p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="display text-2xl">
                {plan.name}{" "}
                <span lang="bn" className="text-lg text-mauve">
                  {plan.bangla}
                </span>
              </h2>
              <p className="text-sm text-mauve">
                {plan.visits} visits a month, {plan.hours ? `${plan.hours} flexible hours` : "extra hours as needed"}, companion calls {plan.calls}.
              </p>
              <p className="tnum mt-2 text-sm">
                {usd(plan.price)} for the first parent, plus 35% for the second: <strong>{usd(monthly(plan))} a month</strong>.
              </p>
            </div>
            {state.cancelled ? (
              <Status tone="off">Ends 1 January</Status>
            ) : state.pausedFrom ? (
              <Status tone="wait">Pause starts 2 January</Status>
            ) : (
              <Status tone="ok">Active</Status>
            )}
          </div>

          {next && (
            <Note className="mt-4">
              You move to {next.name} on 2 January.{" "}
              <button type="button" className="font-semibold text-plum underline" onClick={() => void act("plan.stay")}>
                Stay on {plan.name} instead
              </button>
            </Note>
          )}

          <div className="mt-5 border-t border-line pt-4">
            <p className="mb-2 text-sm font-semibold">How often you pay</p>
            <Segmented
              label="Billing cycle"
              value={state.cycle}
              onChange={async (cycle: Cycle) => {
                if (await act("plan.cycle", { cycle })) toast("Billing changes from your next renewal, 2 January.");
              }}
              options={[
                { value: "monthly", label: "Monthly" },
                { value: "quarterly", label: "Quarterly" },
                { value: "yearly", label: "Yearly" },
              ]}
            />
            <p className="mt-1 text-xs text-mauve">3% off if you pay quarterly, 5% off yearly.</p>
            <p className="tnum mt-2 text-sm">
              {state.cancelled ? (
                "No further charges."
              ) : (
                <>
                  Next charge on 2 January 2027: <strong>{usd(state.pausedFrom ? PAUSE_FEE : perCycle)}</strong>
                  {state.pausedFrom ? " (paused month)." : "."} Discounts apply to the plan fee only.
                </>
              )}
            </p>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Change plan" />
          <ul className="divide-y divide-line border-t border-line">
            {PLANS.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block font-semibold">
                    {p.name}, {usd(monthly(p))} a month
                  </span>
                  <span className="block text-sm text-mauve">
                    {p.forWhom}. {p.visits} visits, {p.hours ? `${p.hours} flexible hours` : "extra hours as needed"}.
                  </span>
                </span>
                {p.id === state.plan ? (
                  <Status tone="ok">Your plan</Status>
                ) : (
                  <Button variant="secondary" onClick={() => setChange(p)} disabled={state.cancelled || state.nextPlan === p.id}>
                    {state.nextPlan === p.id ? "From 2 January" : `Switch to ${p.name}`}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <PanelHeader title="Invoices" />
          <ul className="divide-y divide-line border-t border-line">
            {invoices.map((i) => (
              <li key={i.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
                <span>
                  <span className="block font-semibold">{i.what}</span>
                  <span className="block text-xs text-mauve">
                    {i.id}, {i.date}. {i.note}
                  </span>
                </span>
                <span className="tnum text-right">
                  <span className="block font-semibold">{i.amount}</span>
                  <span className="block text-xs text-leaf">Paid</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <PanelHeader title="Extras, only when you ask" />
          <ul className="divide-y divide-line border-t border-line">
            {EXTRAS.map((x) => (
              <li key={x.item} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 px-4 py-2.5 sm:px-6">
                <span className="font-semibold">{x.item}</span>
                <span className="tnum text-right font-semibold">{x.price}</span>
                <span className="col-span-2 text-xs text-mauve">{x.includes}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="p-4 sm:p-6">
          <h2 className="display text-lg">Pause or stop</h2>
          <p className="mt-1 max-w-[65ch] text-sm">
            Pause for up to 2 months a year, or cancel with effect at the end of the month you have paid for. If your parent has died, call the desk: billing
            stops that day, unused money is returned and there is no fee.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(state.cancelled || state.pausedFrom) && (
              <Button
                variant="secondary"
                onClick={async () => {
                  if (await act("plan.resume")) toast("Your plan carries on as before.");
                }}
              >
                Keep my plan running
              </Button>
            )}
            {!state.cancelled && !state.pausedFrom && (
              <Button variant="secondary" onClick={() => setDialog("pause")}>
                Pause plan
              </Button>
            )}
            {!state.cancelled && (
              <Button variant="danger" onClick={() => setDialog("cancel")}>
                Cancel plan
              </Button>
            )}
          </div>
        </Panel>
      </div>

      <Dialog open={Boolean(change)} onClose={() => setChange(null)} title={change ? `Switch to ${change.name}?` : ""}>
        {change && (
          <>
            <p className="text-sm">
              {upgrade
                ? `Starts today. For the rest of this month you pay the difference, ${usd(proRated)}, now. From 2 January it is ${usd(monthly(change))} a month.`
                : `Starts on 2 January at ${usd(monthly(change))} a month. Nothing to pay now, and you keep ${plan.name} until then.`}
            </p>
            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setChange(null)}>
                Not now
              </Button>
              <Button onClick={confirmChange}>{upgrade ? `Pay ${usd(proRated)} and switch` : `Switch on 2 January`}</Button>
            </div>
          </>
        )}
      </Dialog>

      <Dialog open={dialog === "pause"} onClose={() => setDialog(null)} title="Pause your plan?">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Starts 2 January, for one month at a time, up to 2 months a year.</li>
          <li>{usd(PAUSE_FEE)} a month while paused.</li>
          <li>The weekly call continues and Rumana stays assigned.</li>
          <li>Visits and errands stop.</li>
        </ul>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setDialog(null)}>
            Don't pause
          </Button>
          <Button
            onClick={async () => {
              setDialog(null);
              if (await act("plan.pause")) toast("Pause set from 2 January. We will tell your parents.");
            }}
          >
            Pause from 2 January
          </Button>
        </div>
      </Dialog>

      <Dialog open={dialog === "cancel"} onClose={() => setDialog(null)} title="Cancel your plan?">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Services continue until 1 January, which you have already paid for.</li>
          <li>No further charges, and no cancellation fee.</li>
          {state.cycle !== "monthly" && <li>You paid ahead, so we refund the months after this one.</li>}
          <li>Your parents are told, so nobody simply stops turning up.</li>
          <li>You can download your records afterwards.</li>
        </ul>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setDialog(null)}>
            Keep my plan
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              setDialog(null);
              if (await act("plan.cancel")) toast("Cancelled. Services end on 1 January.");
            }}
          >
            Cancel from 1 January
          </Button>
        </div>
      </Dialog>
    </>
  );
}
