import { Printer, ReceiptText } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ItemRow, ReceiptSlip } from "../../components/care";
import { Button, Dialog, Field, inputClass, PageHeader, Panel, PanelHeader } from "../../components/ui";
import { PLANS, SECOND_PARENT, URGENT_ADVANCE_LIMIT } from "../../data/plans";
import { ELDERS, TODAY } from "../../data/seed";
import type { LedgerLine } from "../../data/types";
import { aboutUsd, dayMonth, taka, usd } from "../../lib/format";
import { needsApproval, useStore } from "../../state/store";

const MONTHS = [
  { key: "2026-12", label: "December 2026" },
  { key: "2026-11", label: "November 2026" },
];

export function Money() {
  const { state, act, toast } = useStore();
  const [month, setMonth] = useState(TODAY.slice(0, 7));
  const [open, setOpen] = useState<LedgerLine | null>(null);
  const [editing, setEditing] = useState(false);
  const [limitError, setLimitError] = useState("");
  const [draft, setDraft] = useState({ amma: String(state.limits.amma), abba: String(state.limits.abba) });

  useEffect(() => {
    setDraft({ amma: String(state.limits.amma), abba: String(state.limits.abba) });
  }, [state.limits.amma, state.limits.abba]);

  const approvals = needsApproval(state.items);
  const committed = state.items.filter((i) => i.state === "approved" && i.vendorCost + i.fee > 0);
  const lines = state.ledger.filter((l) => l.date.startsWith(month));
  const vendor = lines.reduce((s, l) => s + l.vendorCost, 0);
  const fees = lines.reduce((s, l) => s + l.fee, 0);
  const plan = PLANS.find((p) => p.id === state.plan)!;
  const planFee = plan.price * (1 + SECOND_PARENT);

  const saveLimits = async (e: FormEvent) => {
    e.preventDefault();
    if ([draft.amma, draft.abba].some((v) => v.trim() === "" || !(Number(v) >= 0))) {
      setLimitError("Enter an amount for each parent. Use 0 to approve everything yourself.");
      return;
    }
    setLimitError("");
    const clean = (v: string) => Math.round(Number(v));
    const limits = { amma: clean(draft.amma), abba: clean(draft.abba) };
    if (!(await act("limits.set", limits))) return;
    setDraft({ amma: String(limits.amma), abba: String(limits.abba) });
    setEditing(false);
    toast(`Limits saved. Amma ${taka(limits.amma)}, Abba ${taka(limits.abba)}.`);
  };

  const receiptButton = (l: LedgerLine) =>
    l.receipt || l.photo ? (
      <button
        type="button"
        onClick={() => setOpen(l)}
        className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-plum underline underline-offset-4"
      >
        <ReceiptText aria-hidden className="size-4" /> Receipt
        <span className="sr-only"> for {l.what}</span>
      </button>
    ) : (
      <span className="block text-xs text-mauve">{l.noReceipt}</span>
    );

  return (
    <>
      <PageHeader
        title="Money"
        actions={
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" /> Print statement
          </Button>
        }
      >
        The vendor's price and our fee are always two separate numbers. We never keep a balance of your money.
      </PageHeader>

      <div className="space-y-4 lg:space-y-6">
        {approvals.length > 0 && (
          <Panel className="no-print">
            <PanelHeader title="Waiting for your approval" />
            <ul className="divide-y divide-line border-t border-line">
              {approvals.map((i) => (
                <ItemRow key={i.id} item={i} to={`/family/care/${i.id}`} />
              ))}
            </ul>
          </Panel>
        )}

        {committed.length > 0 && (
          <Panel className="no-print">
            <PanelHeader title="Approved, not yet spent" />
            <ul className="divide-y divide-line border-t border-line">
              {committed.map((i) => (
                <ItemRow key={i.id} item={i} to={`/family/care/${i.id}`} />
              ))}
            </ul>
          </Panel>
        )}

        <Panel>
          <PanelHeader
            title="Statement"
            aside={
              <label className="flex items-center gap-2 text-sm">
                <span className="sr-only">Month</span>
                <select className={`${inputClass} !min-h-10 !w-auto !text-sm`} value={month} onChange={(e) => setMonth(e.target.value)}>
                  {MONTHS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            }
          />
          <dl className="tnum grid grid-cols-3 gap-px border-y border-line bg-line text-center">
            {[
              ["Paid to vendors", vendor],
              ["Our fees", fees],
              ["Total", vendor + fees],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-2 py-3">
                <dt className="text-xs text-mauve">{label}</dt>
                <dd className="display text-xl">{taka(value as number)}</dd>
              </div>
            ))}
          </dl>

          {/* Wide screens: a real table. Narrow screens: stacked entries. */}
          <table className="tnum hidden w-full text-left text-sm md:table print:table">
            <thead className="text-xs text-mauve">
              <tr className="border-b border-line">
                <th className="py-2 pl-6 font-semibold">Date</th>
                <th className="py-2 font-semibold">What</th>
                <th className="py-2 font-semibold">Approved by</th>
                <th className="py-2 text-right font-semibold">Vendor</th>
                <th className="py-2 text-right font-semibold">Our fee</th>
                <th className="py-2 pr-6 pl-6 font-semibold">Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {lines.map((l) => (
                <tr key={l.id} className="align-middle">
                  <td className="py-2.5 pl-6 whitespace-nowrap">{dayMonth(l.date)}</td>
                  <td className="py-2.5 pr-3">
                    <span className="font-semibold">{l.what}</span>
                    <span className="block text-xs text-mauve">For {ELDERS[l.elder].call}</span>
                  </td>
                  <td className="py-2.5 pr-3">{l.approvedBy}</td>
                  <td className="py-2.5 text-right">{taka(l.vendorCost)}</td>
                  <td className="py-2.5 text-right">{taka(l.fee)}</td>
                  <td className="max-w-52 py-2.5 pr-6 pl-6">{receiptButton(l)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="tnum divide-y divide-line md:hidden print:hidden">
            {lines.map((l) => (
              <li key={l.id} className="px-4 py-3">
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">{l.what}</span>
                  <span className="font-semibold">{taka(l.vendorCost + l.fee)}</span>
                </div>
                <p className="text-xs text-mauve">
                  {dayMonth(l.date)}, for {ELDERS[l.elder].call}. Vendor {taka(l.vendorCost)}, our fee {taka(l.fee)}.
                </p>
                <p className="text-xs text-mauve">Approved by: {l.approvedBy}</p>
                {receiptButton(l)}
              </li>
            ))}
          </ul>
          {lines.length === 0 && <p className="px-6 py-6 text-sm text-mauve">Nothing spent this month.</p>}
          <p className="border-t border-line px-4 py-3 text-xs text-mauve sm:px-6">
            Vendor bills are added to your next monthly invoice at cost, {aboutUsd(vendor)} so far. Your plan fee of {usd(planFee)} is billed separately, in
            advance.
          </p>
        </Panel>

        <Panel className="no-print p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[55ch]">
              <h2 className="display text-lg">Your spending limits</h2>
              <p className="mt-1 text-sm">
                Anything above <strong className="tnum">{taka(state.limits.amma)}</strong> for Amma, or{" "}
                <strong className="tnum">{taka(state.limits.abba)}</strong> for Abba, waits for your approval. For something urgent when we can't reach you, we
                may advance up to {taka(URGENT_ADVANCE_LIMIT)}, flag it, and add it to the invoice.
              </p>
            </div>
            {!editing && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Change limits
              </Button>
            )}
          </div>
          {editing && (
            <form onSubmit={saveLimits} noValidate className="mt-4 flex flex-wrap items-end gap-3">
              {(["amma", "abba"] as const).map((who) => (
                <Field key={who} label={`${ELDERS[who].call}, in taka`} className="w-40">
                  {(id) => (
                    <input
                      id={id}
                      type="number"
                      inputMode="numeric"
                      min="0"
                      className={inputClass}
                      value={draft[who]}
                      onChange={(e) => setDraft({ ...draft, [who]: e.target.value })}
                    />
                  )}
                </Field>
              ))}
              <Button type="submit">Save limits</Button>
              <Button
                variant="quiet"
                onClick={() => {
                  setEditing(false);
                  setLimitError("");
                  setDraft({ amma: String(state.limits.amma), abba: String(state.limits.abba) });
                }}
              >
                Cancel
              </Button>
              {limitError && (
                <p role="alert" className="w-full text-sm font-semibold text-rose">
                  {limitError}
                </p>
              )}
            </form>
          )}
        </Panel>
      </div>

      <Dialog open={Boolean(open)} onClose={() => setOpen(null)} title={open?.what ?? ""}>
        {open?.receipt && <ReceiptSlip receipt={open.receipt} />}
        {open?.photo && (
          <a href={`/api/media/${open.photo}`} target="_blank" rel="noreferrer" className="mt-3 block">
            <img src={`/api/media/${open.photo}`} alt={`The receipt photo for ${open.what}`} className="max-h-96 rounded-control border border-line" />
          </a>
        )}
        <p className="mt-3 text-xs text-mauve">
          {open?.photo
            ? "The photo your care manager took. Tap it to open it full size."
            : open?.receipt?.readBy
              ? "Read by software from the photo your care manager took, and checked by them before saving."
              : "Sample receipt. In the live service this is the photo taken by your care manager."}
        </p>
      </Dialog>
    </>
  );
}
