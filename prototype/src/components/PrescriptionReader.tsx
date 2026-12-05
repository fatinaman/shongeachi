/*
  Upload a prescription, see what software read from it, and send it to the nurse.
  Nothing here changes the medicine list: it only creates a draft (FR-46, FR-47).
*/
import { FileText, ScanLine, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { ELDERS, PEOPLE } from "../data/seed";
import type { ElderId } from "../data/types";
import { dayLong, dayMonth } from "../lib/format";
import { allergyWarning, drugKey } from "../data/rules";
import { ACCEPT, prepareFile, readPrescription, type PreparedFile, type Prescription } from "../lib/readDocument";
import { useMedicines, useStore } from "../state/store";
import { Button, cx, Dialog, Note, Status } from "./ui";

type Step = { at: "choose"; error?: string } | { at: "reading"; name: string } | { at: "review"; file: PreparedFile; data: Prescription };

/** True when the name on the paper shares no word with the parent chosen. */
function otherPerson(read: string, expected: string) {
  const words = (s: string) =>
    s
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length > 2 && !["mrs", "begum"].includes(w));
  const a = words(read);
  return a.length > 0 && !a.some((w) => words(expected).includes(w) && w !== "rahman");
}

export function PrescriptionReader({ elder, open, onClose }: { elder: ElderId; open: boolean; onClose: () => void }) {
  const { act, toast } = useStore();
  const medicines = useMedicines(elder);
  const person = ELDERS[elder];
  const [step, setStep] = useState<Step>({ at: "choose" });
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const input = useRef<HTMLInputElement>(null);
  // Counts attempts, so an answer that arrives after the box was closed is ignored.
  const attempt = useRef(0);

  const close = () => {
    attempt.current += 1;
    setStep({ at: "choose" });
    setSkip(new Set());
    onClose();
  };

  const run = async (chosen: File) => {
    const mine = ++attempt.current;
    setSkip(new Set());
    setStep({ at: "reading", name: chosen.name });
    try {
      const file = await prepareFile(chosen);
      const { data } = await readPrescription(file);
      if (mine !== attempt.current) return;
      if (data.documentType !== "prescription") setStep({ at: "choose", error: "That does not look like a prescription. Try another photo." });
      else if (!data.medicines.length && !data.instructions.length)
        setStep({ at: "choose", error: "Nothing could be read. Take a closer, brighter photo with the whole page in view." });
      else setStep({ at: "review", file, data });
    } catch (error) {
      if (mine === attempt.current) setStep({ at: "choose", error: (error as Error).message });
    }
  };

  const toggle = (key: string) =>
    setSkip((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const send = async () => {
    if (step.at !== "review") return;
    const { data, file } = step;
    const sent = await act("draft.create", {
      elder,
      date: data.date,
      doctor: data.doctor,
      patientName: data.patientName,
      medicines: data.medicines.filter((_, i) => !skip.has(`m${i}`)),
      instructions: data.instructions.filter((_, i) => !skip.has(`i${i}`)),
      warnings: data.warnings,
      image: file.preview,
      handwritten: data.handwriting === "handwritten" || data.handwriting === "mixed",
    });
    if (!sent) return;
    toast(`Sent to ${PEOPLE.lead.name} to check. Nothing is active yet.`);
    close();
  };

  const kept = step.at === "review" ? step.data.medicines.length + step.data.instructions.length - skip.size : 0;

  return (
    <Dialog open={open} onClose={close} title={`Read a prescription for ${person.call}`}>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Prescription photo or PDF"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (chosen) void run(chosen);
        }}
      />

      {step.at === "choose" && (
        <>
          <p className="text-sm">
            Take or choose a clear photo of the whole page. Software lists the medicines and instructions for you to look over, then our nurse checks them
            against the paper.
          </p>
          <div className="mt-3 rounded-control border border-line bg-white p-3 text-sm">
            <p className="font-semibold">Printed prescriptions read best</p>
            <p className="mt-1 text-mauve">
              Handwritten ones can be read too, but doctors' handwriting is often misread: a medicine can be missed, or confused with one whose name looks
              alike. Our nurse always checks the paper itself before anything is used.
            </p>
          </div>
          <Note tone="action" className="mt-3">
            <strong>Prototype: use sample documents only.</strong> The file is sent to Google's free Gemini service, which may keep it, use it to improve their
            products and have people review it.
          </Note>
          {step.error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-rose">
              {step.error}
            </p>
          )}
          <Button size="lg" className="mt-4 w-full" onClick={() => input.current?.click()}>
            <ScanLine aria-hidden className="size-5" /> Choose a photo or PDF
          </Button>
        </>
      )}

      {step.at === "reading" && (
        <div role="status" className="py-6 text-center">
          <ScanLine aria-hidden className="mx-auto size-10 animate-pulse text-plum" />
          <p className="mt-3 font-semibold">Reading the prescription</p>
          <p className="text-sm break-words text-mauve">{step.name}. This can take up to a minute.</p>
        </div>
      )}

      {step.at === "review" && (
        <>
          <div className="flex items-start gap-3">
            {step.file.preview ? (
              <a href={step.file.preview} target="_blank" rel="noreferrer" onClick={(e) => e.preventDefault()} className="shrink-0">
                <img src={step.file.preview} alt="The page you uploaded" className="max-h-32 w-24 rounded-paper border border-line object-cover object-top" />
              </a>
            ) : (
              <FileText aria-hidden className="size-10 shrink-0 text-plum" />
            )}
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{step.data.doctor || "Doctor's name not read"}</p>
              <p className="text-mauve">
                {step.data.date ? `${dayMonth(step.data.date)} ${step.data.date.slice(0, 4)}` : "Date not read"}
                {step.data.patientName && `, for ${step.data.patientName}`}
              </p>
              <Status tone="action" className="mt-2">
                Draft, read by software
              </Status>
            </div>
          </div>

          {step.data.handwriting !== "printed" && step.data.handwriting !== "" && (
            <Note tone="late" className="mt-3">
              <p className="font-semibold">{step.data.handwriting === "mixed" ? "The medicines were filled in by hand" : "This prescription is handwritten"}</p>
              <p>Software often misreads handwriting. Compare every medicine and dose below with the paper, and untick anything you are not sure of.</p>
            </Note>
          )}
          {otherPerson(step.data.patientName, person.name) && (
            <Note tone="late" className="mt-3 font-semibold">
              The paper says "{step.data.patientName}", but you are adding it for {person.name}. Check before sending.
            </Note>
          )}
          {(!step.data.readable || step.data.warnings.length > 0) && (
            <Note tone="action" className="mt-3">
              <p className="font-semibold">{step.data.readable ? "Parts to check" : "This photo is hard to read"}</p>
              <ul className="list-disc pl-5">
                {step.data.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Note>
          )}

          {step.data.medicines.length > 0 && <h3 className="mt-4 font-bold">Medicines</h3>}
          <ul className="divide-y divide-line">
            {step.data.medicines.map((m, i) => {
              const allergy = allergyWarning(m.name, person.allergies);
              const already = medicines.find((x) => drugKey(x.name) === drugKey(m.name));
              return (
                <li key={`${m.name}-${i}`} className="py-2">
                  <label className={cx("flex cursor-pointer gap-3", skip.has(`m${i}`) && "opacity-50")}>
                    <input type="checkbox" className="mt-1 size-5 shrink-0 accent-plum" checked={!skip.has(`m${i}`)} onChange={() => toggle(`m${i}`)} />
                    <span className="min-w-0 text-sm">
                      <span className="block font-semibold">{m.name}</span>
                      <span className="block">{[m.dose, m.timing, m.duration].filter(Boolean).join(". ") || "Dose not read"}</span>
                      {m.written && <span className="block text-xs break-words text-mauve">On the paper: {m.written}</span>}
                      {already && <span className="block text-xs text-mauve">Already on the list: {already.name}.</span>}
                      {m.unclear && <span className="block text-xs font-semibold text-amber-ink">Hard to read. Check this one carefully.</span>}
                      {allergy && (
                        <span className="mt-1 flex items-start gap-1.5 font-bold text-rose">
                          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {allergy}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          {step.data.instructions.length > 0 && <h3 className="mt-3 font-bold">Instructions, to become care items</h3>}
          <ul className="divide-y divide-line">
            {step.data.instructions.map((line, i) => (
              <li key={`${line.text}-${i}`} className="py-2">
                <label className={cx("flex cursor-pointer gap-3", skip.has(`i${i}`) && "opacity-50")}>
                  <input type="checkbox" className="mt-1 size-5 shrink-0 accent-plum" checked={!skip.has(`i${i}`)} onChange={() => toggle(`i${i}`)} />
                  <span className="min-w-0 text-sm">
                    <span className="block font-semibold break-words">{line.text}</span>
                    <span className="block text-xs text-mauve">Due {dayLong(line.due)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>

          <p className="mt-3 text-xs text-mauve">
            Software can misread a drug or dose. Nothing goes on the medicine list or the emergency card until {PEOPLE.lead.name} confirms it.
          </p>
          <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => input.current?.click()}>
              Try another photo
            </Button>
            <Button disabled={kept === 0} onClick={send}>
              Send to our nurse to check
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
