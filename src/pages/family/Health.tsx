import { FileText, Printer, ScanLine, TriangleAlert, Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useParams, useSearchParams } from "react-router";
import { PrescriptionReader } from "../../components/PrescriptionReader";
import { Button, ButtonLink, inputClass, Note, PageHeader, Panel, PanelHeader, Segmented, Status } from "../../components/ui";
import { ELDERS, PEOPLE, TODAY } from "../../data/seed";
import { prepareFile } from "../../lib/readDocument";
import type { ElderId } from "../../data/types";
import { dayMonth } from "../../lib/format";
import { familyPlace, useMedicines, useStore } from "../../state/store";

const asElder = (v: string | null | undefined): ElderId => (v === "abba" ? "abba" : "amma");

export function Health() {
  const [params, setParams] = useSearchParams();
  const elder = asElder(params.get("who"));
  const e = ELDERS[elder];
  const { state, act, toast, demo } = useStore();
  const medicines = useMedicines(elder);
  const [question, setQuestion] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const drafts = state.drafts.filter((d) => d.elder === elder);
  const docs = state.documents.filter((d) => d.elder === elder);

  const addQuestion = async (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text) return;
    if (!(await act("question.add", { elder, text }))) return;
    setQuestion("");
    toast("Added. Rumana takes it to the next doctor visit.");
  };

  return (
    <>
      <PageHeader
        title="Health record"
        actions={
          <ButtonLink to={`/family/health/summary/${elder}`}>
            <Printer aria-hidden className="size-4" /> One-page summary
          </ButtonLink>
        }
      >
        What a doctor needs, in one place. A person confirms every medicine against its prescription.
      </PageHeader>

      <Segmented
        label="Whose record"
        className="mb-4"
        value={elder}
        onChange={(v) => setParams({ who: v }, { replace: true })}
        options={[
          { value: "amma", label: `Amma, ${ELDERS.amma.age}` },
          { value: "abba", label: `Abba, ${ELDERS.abba.age}` },
        ]}
      />

      <div className="space-y-4 lg:space-y-6">
        <Panel className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <div>
            <h2 className="display text-lg">Allergies</h2>
            {e.allergies.length ? (
              <p className="mt-1 flex items-center gap-2 font-bold text-rose">
                <TriangleAlert aria-hidden className="size-5" /> {e.allergies.join(", ")}
              </p>
            ) : (
              <p className="mt-1">None known</p>
            )}
          </div>
          <div>
            <h2 className="display text-lg">Conditions</h2>
            <ul className="mt-1">
              {e.conditions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </Panel>

        {drafts.map((d) => (
          <Panel key={d.id} className="border-2 border-dashed !border-amber p-4 sm:p-6">
            <Status tone="action">Draft, not active</Status>
            {d.medicines.map((m, i) => (
              <p key={`${m.name}-${i}`} className="mt-2 font-semibold">
                {m.name}
                <span className="font-normal">, {[m.dose, m.timing.toLowerCase()].filter(Boolean).join(", ") || "dose not read"}</span>
              </p>
            ))}
            {d.instructions.map((line, i) => (
              <p key={`${line.text}-${i}`} className="mt-2 text-sm">
                To do: {line.text}
              </p>
            ))}
            <p className="mt-2 max-w-[62ch] text-sm text-mauve">
              Read by software from the prescription{d.date && ` of ${dayMonth(d.date)}`}. It is not on the medicine list or the emergency card until{" "}
              {PEOPLE.lead.name}, our nurse, checks it against the paper.
            </p>
            {demo && (
              <ButtonLink to="/office?tab=drafts" variant="quiet" className="mt-1">
                Demo mode: open the nurse's check
              </ButtonLink>
            )}
          </Panel>
        ))}

        <Panel>
          <PanelHeader title="Medicines" aside={<span className="text-sm text-mauve">{medicines.length} confirmed</span>} />
          <ul className="divide-y divide-line border-t border-line">
            {medicines.map((m) => (
              <li key={m.name} className="grid grid-cols-1 gap-x-4 px-4 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] sm:px-6">
                <span className="font-semibold">{m.name}</span>
                <span className="text-sm">
                  {m.dose}. {m.timing}.
                </span>
                <span className="text-xs text-mauve">
                  <span>{m.source}</span>. <span>{`Confirmed by ${m.confirmedBy}`}</span>.
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6">
          <Panel>
            <PanelHeader title="Questions for the doctor" />
            <ul className="divide-y divide-line border-t border-line">
              {state.questions[elder].map((q, i) => (
                <li key={`${q}-${i}`} className="px-4 py-2.5 text-sm sm:px-6">
                  {q}
                </li>
              ))}
              {state.questions[elder].length === 0 && <li className="px-6 py-3 text-sm text-mauve">No questions yet.</li>}
            </ul>
            <form onSubmit={addQuestion} className="flex gap-2 border-t border-line px-4 py-3 sm:px-6">
              <input
                aria-label="Your question for the doctor"
                placeholder="Add your question"
                className={inputClass}
                value={question}
                onChange={(ev) => setQuestion(ev.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={!question.trim()}>
                Add
              </Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader title="Prescriptions and reports" />
            <ul className="divide-y divide-line border-t border-line">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-6">
                  <FileText aria-hidden className="size-5 shrink-0 text-plum" />
                  <span className="min-w-0 flex-1 text-sm">
                    {d.hasFile ? (
                      <a href={`/api/documents/${d.id}/file`} target="_blank" rel="noreferrer" className="block break-words font-semibold text-plum underline">
                        {d.name}
                      </a>
                    ) : (
                      <span className="block break-words">{d.name}</span>
                    )}
                    <span className="block text-xs text-mauve">{dayMonth(d.date)} 2026</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3 sm:px-6">
              <Button onClick={() => setReading(true)}>
                <ScanLine aria-hidden className="size-4" /> Read a prescription
              </Button>
              <input
                ref={file}
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  ev.target.value = "";
                  if (!f) return;
                  try {
                    const file = await prepareFile(f);
                    if (await act("document.add", { elder, name: file.name, mimeType: file.mimeType, data: file.data })) toast("Document saved to the record.");
                  } catch (error) {
                    toast((error as Error).message);
                  }
                }}
              />
              <Button variant="secondary" onClick={() => file.current?.click()}>
                <Upload aria-hidden className="size-4" /> Just file a document
              </Button>
            </div>
          </Panel>
        </div>
      </div>
      <PrescriptionReader elder={elder} open={reading} onClose={() => setReading(false)} />
    </>
  );
}

export function HealthSummary() {
  const { elder: id } = useParams();
  const elder = asElder(id);
  const e = ELDERS[elder];
  const { state } = useStore();
  const medicines = useMedicines(elder);

  return (
    <>
      <PageHeader
        title="One-page summary"
        back={{ to: `/family/health?who=${elder}`, label: "Health record" }}
        actions={
          <Button onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" /> Print or save as PDF
          </Button>
        }
      >
        Take this to a doctor visit.
      </PageHeader>

      <article className="print-flush mx-auto max-w-2xl rounded-paper border border-line bg-white p-5 shadow-[0_10px_30px_-18px_rgb(102_64_30/0.4)] sm:p-8">
        <header className="border-b-2 border-ink pb-3">
          <h2 className="display text-2xl">
            {e.name}, {e.age}
          </h2>
          <p className="text-sm">
            {familyPlace(state)}. Prepared {dayMonth(TODAY)} {TODAY.slice(0, 4)} by Shongeachi.
          </p>
        </header>
        <p className="mt-3 font-bold">Allergies: {e.allergies.join(", ") || "none known"}</p>
        <h3 className="mt-4 font-bold">Conditions</h3>
        <p className="text-sm">{e.conditions.join(", ")}</p>
        <h3 className="mt-4 font-bold">Current medicines</h3>
        <table className="mt-1 w-full text-left text-sm">
          <tbody>
            {medicines.map((m) => (
              <tr key={m.name} className="border-b border-line align-top">
                <th className="py-1.5 pr-3 font-semibold">{m.name}</th>
                <td className="py-1.5">
                  {m.dose}, {m.timing.toLowerCase()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="mt-4 font-bold">Questions to ask</h3>
        {state.questions[elder].length ? (
          <ul className="list-disc pl-5 text-sm">
            {state.questions[elder].map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">None recorded.</p>
        )}
        <h3 className="mt-4 font-bold">Seen this month</h3>
        <p className="text-sm">
          {elder === "amma"
            ? "Knee pain on stairs. Two night doses of Metformin missed (29 and 30 Nov). HbA1c test overdue since 30 Nov."
            : "Hearing better with new batteries. Eye check-up booked for 10 Dec."}
        </p>
        <p className="mt-5 border-t border-line pt-2 text-xs text-mauve">
          Prepared by non-clinical staff from confirmed prescriptions. Not a diagnosis. Please check doses against the original prescription.
        </p>
      </article>
      {state.drafts.some((d) => d.elder === elder && d.medicines.length > 0) && (
        <Note className="no-print mx-auto mt-3 max-w-2xl">Draft medicines are left off until our nurse confirms them.</Note>
      )}
    </>
  );
}
