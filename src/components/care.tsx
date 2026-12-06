/* Pieces specific to care items, money and proof. */
import { Check, Pause, Play, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ELDERS, TODAY } from "../data/seed";
import type { CareItem, Receipt } from "../data/types";
import { aboutUsd, dayLong, daysBetween, stamp, taka } from "../lib/format";
import { cx, Status, type Tone } from "./ui";

/* ---------- Words and tone for each state ---------- */

export function itemStatus(item: CareItem): { tone: Tone; label: string } {
  if (item.awaitingQuote) return { tone: "wait", label: "Waiting for our price" };
  switch (item.state) {
    case "proposed":
      return { tone: "action", label: "Needs your approval" };
    case "approved":
      return { tone: "wait", label: "Approved" };
    case "paid":
      return { tone: "wait", label: "Paid" };
    case "arranged":
      return { tone: "wait", label: "Booked" };
    case "done":
      return { tone: "ok", label: "Done, check it" };
    case "verified":
      return { tone: "ok", label: "Done and checked" };
    case "overdue": {
      const late = daysBetween(item.due, TODAY);
      return { tone: "late", label: `${late} day${late === 1 ? "" : "s"} overdue` };
    }
    case "refused":
      return { tone: "off", label: item.refusedBy ? `${item.refusedBy} said no` : "Declined" };
    case "cancelled":
      return { tone: "off", label: "Cancelled" };
  }
}

export function ItemStatus({ item }: { item: CareItem }) {
  const s = itemStatus(item);
  return <Status tone={s.tone}>{s.label}</Status>;
}

export function ItemRow({ item, to }: { item: CareItem; to: string }) {
  const total = item.vendorCost + item.fee;
  return (
    <li>
      <Link to={to} className="flex flex-col gap-2 px-4 py-3.5 hover:bg-sand/70 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
        <span className="min-w-0">
          <span className="block font-semibold">{item.title}</span>
          <span className="block text-sm text-mauve">
            For {ELDERS[item.elder].call}. {item.owner.split(" ")[0]} has it, due {dayLong(item.due)}.
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
          <ItemStatus item={item} />
          {total > 0 && <span className="tnum text-sm font-semibold">{taka(total)}</span>}
        </span>
      </Link>
    </li>
  );
}

/* ---------- Progress through the care item states ---------- */

const STEPS = [
  { key: "proposed", label: "Proposed" },
  { key: "approved", label: "Approved" },
  { key: "paid", label: "Paid" },
  { key: "arranged", label: "Booked" },
  { key: "done", label: "Done" },
  { key: "verified", label: "Checked" },
] as const;

export function StateTrack({ item }: { item: CareItem }) {
  // Items with no cost skip "Paid".
  const free = item.vendorCost + item.fee === 0 && !item.awaitingQuote;
  const steps = STEPS.filter((s) => !(free && s.key === "paid"));

  if (item.state === "refused" || item.state === "cancelled") {
    return (
      <p className="flex items-center gap-2 text-sm text-mauve">
        <X aria-hidden className="size-4" /> Stopped after it was proposed. Nothing was bought or charged.
      </p>
    );
  }

  const late = item.state === "overdue";
  // An overdue item was approved (and perhaps paid) but not yet booked.
  const reached = late ? steps.findIndex((s) => s.key === "approved") : steps.findIndex((s) => s.key === item.state);

  return (
    <ol className="flex flex-col sm:flex-row" aria-label="Progress">
      {steps.map((step, i) => {
        const done = i <= reached;
        const next = i === reached + 1;
        return (
          <li key={step.key} aria-current={next ? "step" : undefined} className="relative flex flex-1 items-center gap-3 pb-4 last:pb-0 sm:flex-col sm:gap-1.5 sm:pb-0">
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className={cx(
                  "absolute top-6 bottom-0 left-3 w-0.5 -translate-x-1/2 sm:top-3 sm:bottom-auto sm:left-[calc(50%+0.875rem)] sm:h-0.5 sm:w-[calc(100%-1.75rem)] sm:translate-x-0",
                  i < reached ? "bg-leaf" : "bg-line",
                )}
              />
            )}
            <span
              aria-hidden
              className={cx(
                "grid size-6 shrink-0 place-items-center rounded-full border-2",
                done && "border-leaf bg-leaf text-white",
                !done && next && late && "border-rose bg-rose-tint",
                !done && next && !late && "border-plum bg-white",
                !done && !next && "border-line bg-white",
              )}
            >
              {done && <Check className="size-3.5" strokeWidth={3.5} />}
            </span>
            <span className={cx("text-sm sm:text-center", done || next ? "font-semibold" : "text-mauve")}>
              {step.label}
              <span className="sr-only">{done ? ", complete" : next ? ", next" : ", not yet"}</span>
              {next && late && <span className="ml-1 text-rose sm:ml-0 sm:block">Late</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- Money ---------- */

export function Quote({ item }: { item: CareItem }) {
  const total = item.vendorCost + item.fee;
  return (
    <dl className="tnum text-sm">
      <div className="flex justify-between gap-4 py-1.5">
        <dt>Vendor's price</dt>
        <dd>{taka(item.vendorCost)}</dd>
      </div>
      <div className="flex justify-between gap-4 py-1.5">
        <dt>
          Our fee
          {item.feeNote && <span className="block text-xs text-mauve">{item.feeNote}</span>}
        </dt>
        <dd>{taka(item.fee)}</dd>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-ink/30 pt-2 text-base font-bold">
        <dt>Total</dt>
        <dd className="text-right">
          {taka(total)}
          <span className="block text-xs font-normal text-mauve">{aboutUsd(total)}</span>
        </dd>
      </div>
    </dl>
  );
}

export function ReceiptSlip({ receipt }: { receipt: Receipt }) {
  const total = receipt.lines.reduce((sum, l) => sum + l.amount, 0);
  return (
    <figure className="tnum rounded-paper border border-line bg-white px-4 py-3 text-sm shadow-[0_2px_10px_-4px_rgb(102_64_30/0.2)]">
      <figcaption className="border-b border-dashed border-line-strong pb-2">
        <span className="block font-bold">{receipt.vendor}</span>
        <span className="text-xs text-mauve">
          Receipt {receipt.number || "(no number)"}, {receipt.at ? `${receipt.at.slice(8)}/${receipt.at.slice(5, 7)}/${receipt.at.slice(0, 4)}` : "date not read"}
        </span>
      </figcaption>
      <ul className="py-2">
        {receipt.lines.map((l) => (
          <li key={l.label} className="flex justify-between gap-4 py-0.5">
            <span>{l.label}</span>
            <span>{taka(l.amount)}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-between border-t border-dashed border-line-strong pt-2 font-bold">
        <span>Paid to vendor</span>
        <span>{taka(total)}</span>
      </div>
    </figure>
  );
}

export function History({ item }: { item: CareItem }) {
  return (
    <ol className="space-y-3">
      {[...item.history].reverse().map((h, i) => (
        <li key={h.at + h.what + i} className="text-sm">
          <span className="block">{h.what}</span>
          <span className="text-xs text-mauve">
            {h.who}, {stamp(h.at)} Dhaka time
          </span>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Voice note and photo ---------- */

const BARS = [5, 9, 14, 20, 12, 8, 17, 24, 19, 11, 7, 13, 22, 26, 18, 10, 6, 12, 19, 15, 9, 21, 25, 16, 8, 5, 11, 18, 23, 14, 9, 6];

export function VoiceNote({ from, seconds, text, bangla }: { from: string; seconds: number; text: string; bangla: string }) {
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setAt((v) => v + 0.5), 500);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (at >= seconds) {
      setPlaying(false);
      setAt(0);
    }
  }, [at, seconds]);

  const clock = (s: number) => `0:${String(Math.floor(s)).padStart(2, "0")}`;

  return (
    <div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause voice note" : "Play voice note"}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-plum text-white hover:bg-plum-deep"
        >
          {playing ? <Pause aria-hidden className="size-5" fill="currentColor" /> : <Play aria-hidden className="ml-0.5 size-5" fill="currentColor" />}
        </button>
        <div aria-hidden className="flex h-8 min-w-0 flex-1 items-center gap-[3px] overflow-hidden">
          {BARS.map((h, i) => (
            <span key={i} style={{ height: h }} className={cx("w-1 shrink-0 rounded-full", i / BARS.length < at / seconds ? "bg-plum" : "bg-plum-mid/50")} />
          ))}
        </div>
        <span className="tnum text-sm text-mauve">{clock(playing || at ? at : seconds)}</span>
      </div>
      <p className="mt-2 text-xs text-mauve">{from}. A sample note, without sound.</p>
      <details className="mt-2">
        <summary className="min-h-9 text-sm font-semibold text-plum">What she says</summary>
        <p lang="bn" className="mt-1 font-voice text-base leading-relaxed">
          {bangla}
        </p>
        <p className="mt-2 font-voice text-base leading-relaxed text-mauve italic">{text}</p>
      </details>
    </div>
  );
}

/** Stands in for the visit photo: a weekly pill box with two night tablets left in. */
export function PillBox({ caption }: { caption: string }) {
  const days = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
  const missed = new Set([1, 2]);
  return (
    <figure>
      <svg viewBox="0 0 296 112" className="w-full rounded-control bg-plum-tint" role="img" aria-label={`${caption}. Night tablets for Sunday and Monday are still in the box.`}>
        {days.map((d, i) => {
          const x = 14 + i * 39;
          const taken = i < 4;
          return (
            <g key={d}>
              <text x={x + 17} y="18" textAnchor="middle" className="fill-ink text-[11px] font-semibold">
                {d}
              </text>
              {[0, 1].map((row) => {
                const y = 26 + row * 40;
                const full = row === 0 ? i > 3 : !taken || missed.has(i);
                const flag = row === 1 && missed.has(i);
                return (
                  <g key={row}>
                    <rect x={x} y={y} width="34" height="34" rx="6" className={cx("fill-white", flag ? "stroke-rose" : "stroke-plum-mid")} strokeWidth={flag ? 2.5 : 1} />
                    {full && (
                      <>
                        <ellipse cx={x + 12} cy={y + 14} rx="7" ry="4.5" className="fill-amber" />
                        <circle cx={x + 22} cy={y + 23} r="5" className="fill-plum-mid" />
                      </>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-xs text-mauve">
        {caption}. Drawn stand-in for a photo. Top row morning, bottom row night.
      </figcaption>
    </figure>
  );
}
