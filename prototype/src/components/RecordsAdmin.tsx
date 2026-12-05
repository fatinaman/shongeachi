/*
  Office, administrator: voice notes from visits and receipts, for every family. Each file opens
  through /api/media/<id>, which checks the account and records that it was opened.
*/
import { Download, FileImage } from "lucide-react";
import { useState } from "react";
import type { MediaItem } from "../data/types";
import { dayLong, stamp, taka } from "../lib/format";
import { useStore } from "../state/store";
import { cx, inputClass, PanelHeader, Segmented } from "./ui";

const LINK = "inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-plum underline underline-offset-4 hover:text-ink";
const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const fileUrl = (m: { id: string } | string, download = false) => `/api/media/${typeof m === "string" ? m : m.id}${download ? "?download" : ""}`;

/** A spreadsheet of the receipts shown, for the accounts. */
function csv(rows: string[][]) {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

function Voice({ m }: { m: MediaItem }) {
  return (
    <li className="grid gap-2 px-4 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center">
      <div>
        <p className="font-semibold">{m.about}</p>
        <p className="text-sm text-mauve">
          <span>{m.family}</span>. <span>{stamp(m.at)}</span>. <span>{size(m.size)}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <audio controls preload="none" src={fileUrl(m)} className="h-10 max-w-full min-w-0 flex-1" aria-label={`Voice note: ${m.about}`} />
        <a className={LINK} href={fileUrl(m, true)}>
          <Download aria-hidden className="size-4" /> Download
        </a>
      </div>
    </li>
  );
}

export function Records() {
  const { state } = useStore();
  const [kind, setKind] = useState<"voice" | "receipt">("voice");
  const [family, setFamily] = useState("");
  const voices = state.allMedia.filter((m) => m.kind === "voice" && (!family || m.familyId === family));
  const lines = state.allLedger.filter((l) => !family || l.familyId === family);
  const withPhoto = lines.filter((l) => l.photo).length;
  const spent = lines.reduce((sum, l) => sum + l.vendorCost + l.fee, 0);

  const download = () => {
    const rows = [
      ["Date", "Family", "What", "Paid (Tk)", "Fee (Tk)", "Approved by", "Shop", "Receipt number", "Receipt photo"],
      ...lines.map((l) => [
        l.date,
        l.family,
        l.what,
        String(l.vendorCost),
        String(l.fee),
        l.approvedBy,
        l.receipt?.vendor ?? "",
        l.receipt?.number ?? "",
        l.photo ? `${location.origin}${fileUrl(l.photo)}` : (l.noReceipt ?? ""),
      ]),
    ];
    const url = URL.createObjectURL(new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `shongeachi-receipts${family ? `-${family}` : ""}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PanelHeader title="Voice notes and receipts" aside={<span className="text-xs text-mauve">Every opening is recorded in the audit log</span>} />
      <div className="flex flex-wrap items-end gap-3 px-4 pb-4 sm:px-6">
        <Segmented
          label="Show"
          value={kind}
          onChange={setKind}
          options={[
            { value: "voice", label: `Voice notes (${voices.length})` },
            { value: "receipt", label: `Receipts (${lines.length})` },
          ]}
        />
        <label className="text-sm font-semibold">
          <span className="block">Family</span>
          <select className={`${inputClass} mt-1 max-w-64`} value={family} onChange={(e) => setFamily(e.target.value)}>
            <option value="">All families</option>
            {state.allFamilies.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {kind === "voice" && (
        <>
          {voices.length === 0 && (
            <p className="px-4 pb-5 text-sm sm:px-6">No voice notes yet. Care managers record them at the end of a visit, with the parents' consent.</p>
          )}
          <ul className="divide-y divide-line border-t border-line">
            {voices.map((m) => (
              <Voice key={m.id} m={m} />
            ))}
          </ul>
        </>
      )}

      {kind === "receipt" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm sm:px-6">
            <p>
              <span className="tnum font-bold">{taka(spent)}</span> <span>spent.</span> <span>{`${withPhoto} with a photo kept`}</span>
            </p>
            <button type="button" className={LINK} onClick={download} disabled={!lines.length}>
              <Download aria-hidden className="size-4" /> Download as a spreadsheet
            </button>
          </div>
          {lines.length === 0 && <p className="px-4 pb-5 text-sm sm:px-6">No spending recorded.</p>}
          <ul className="divide-y divide-line border-t border-line">
            {lines.map((l) => (
              <li key={`${l.familyId}-${l.id}`} className="grid gap-2 px-4 py-3 sm:px-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-start">
                <div>
                  <p className="font-semibold">{l.what}</p>
                  <p className="text-sm text-mauve">
                    <span>{l.family}</span>. <span>{dayLong(l.date)}</span>. <span>{l.approvedBy}</span>
                  </p>
                </div>
                <div className="text-sm">
                  {l.receipt ? (
                    <>
                      <p className="font-semibold">{[l.receipt.vendor, l.receipt.number].filter(Boolean).join(", ")}</p>
                      <ul className="tnum text-mauve">
                        {l.receipt.lines.slice(0, 4).map((r, i) => (
                          <li key={`${r.label}-${i}`} className="flex justify-between gap-3">
                            <span>{r.label}</span>
                            <span>{taka(r.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className={cx(!l.photo && "text-mauve")}>{l.noReceipt}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 md:flex-col md:items-end">
                  <span className="tnum font-bold">{taka(l.vendorCost + l.fee)}</span>
                  {l.photo && (
                    <span className="flex gap-3">
                      <a className={LINK} href={fileUrl(l.photo)} target="_blank" rel="noreferrer">
                        <FileImage aria-hidden className="size-4" /> Photo
                      </a>
                      <a className={LINK} href={fileUrl(l.photo, true)} aria-label={`Download the receipt photo: ${l.what}`}>
                        <Download aria-hidden className="size-4" /> Download
                      </a>
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
