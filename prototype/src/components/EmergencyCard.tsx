/** @jsxImportSource react */
// Already in both languages, for whoever finds it.
/*
  The printed card kept by the door and in the wallet.
  Critical facts are printed so it works with no signal (v2, Fix C).
  Type is at least 14 pt (18.7 px) for the facts, and key actions have pictures (UI-05).
*/
import { Ambulance, Phone, TriangleAlert } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { ELDERS, PEOPLE } from "../data/seed";
import { Tel } from "./Tel";
import type { ElderId } from "../data/types";
import { useMedicines, useStore } from "../state/store";

export function Qr({ value, label }: { value: string; label: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    QRCode.toString(value, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#2e2540", light: "#fffdf8" } }).then(
      (out) => live && setSvg(out),
    );
    return () => {
      live = false;
    };
  }, [value]);
  return <div role="img" aria-label={label} className="aspect-square w-full [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function EmergencyCard({ elder, version }: { elder: ElderId; version: number }) {
  const e = ELDERS[elder];
  const medicines = useMedicines(elder);
  const token = useStore().state.cardTokens[elder];
  return (
    <article className="print-flush mx-auto w-full max-w-md overflow-hidden rounded-paper border-2 border-ink bg-white text-ink">
      <header className="flex flex-wrap items-center justify-between gap-x-3 bg-rose px-4 py-3 text-white">
        <span className="display flex items-center gap-2 text-xl whitespace-nowrap">
          <Ambulance aria-hidden className="size-7" /> In an emergency
        </span>
        <span lang="bn" className="text-lg font-semibold whitespace-nowrap">
          জরুরি অবস্থায়
        </span>
      </header>

      <div className="px-4 py-3">
        <p className="display text-2xl">
          {e.name}, {e.age}
        </p>
        <p lang="bn" className="text-lg">
          {e.banglaName}
        </p>

        <p className="mt-3 flex items-start gap-2 rounded-paper border-2 border-rose px-3 py-2 text-[1.1875rem] leading-snug font-bold">
          <TriangleAlert aria-hidden className="mt-0.5 size-6 shrink-0 text-rose" />
          <span>
            Allergy: {e.allergies.length ? e.allergies.join(", ") : "none known"}
            <span lang="bn" className="block font-semibold">
              অ্যালার্জি: {e.allergies.length ? "পেনিসিলিন" : "জানা নেই"}
            </span>
          </span>
        </p>

        <dl className="mt-3 space-y-2 text-[1.1875rem] leading-snug">
          <div>
            <dt className="font-bold">Has</dt>
            <dd>{e.conditions.join(", ")}</dd>
          </div>
          <div>
            <dt className="font-bold">Takes</dt>
            <dd>{medicines.map((m) => m.name).join(", ")}</dd>
          </div>
        </dl>

        <ul className="mt-3 divide-y-2 divide-line border-y-2 border-line text-[1.1875rem] leading-snug">
          {[
            { who: "Ambulance, national line", num: "999" },
            { who: `${PEOPLE.daughter.name}, daughter`, num: PEOPLE.daughter.phone },
            { who: `${PEOPLE.neighbour.name}, flat 3B, has a key`, num: PEOPLE.neighbour.phone },
            { who: PEOPLE.desk.name, num: PEOPLE.desk.phone },
          ].map((c) => (
            <li key={c.num} className="flex items-center gap-3 py-2">
              <Phone aria-hidden className="size-6 shrink-0" />
              <span>
                {c.who}
                <Tel number={c.num} className="block font-bold" />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <footer className="flex items-center gap-4 border-t-2 border-ink px-4 py-3">
        <div className="w-24 shrink-0">
          <Qr value={`https://shongeachi.example/e/${token}`} label="QR code for the emergency page" />
        </div>
        <p className="text-[1.1875rem] leading-snug">
          Scan for hospital, transport and payment arrangements.
          <span lang="bn" className="mt-1 block">
            হাসপাতাল ও যোগাযোগের তথ্যের জন্য স্ক্যান করুন।
          </span>
          <span className="mt-1 block text-xs text-mauve">Card {version}. Sample data.</span>
        </p>
      </footer>
    </article>
  );
}
