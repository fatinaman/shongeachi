/* The care lead's check: the paper on one side, what software read on the other, every field editable. */
import { useState } from "react";
import { ELDERS, PEOPLE, TODAY } from "../data/seed";
import type { Draft, DraftInstruction, DraftMedicine } from "../data/types";
import { dayMonth } from "../lib/format";
import { allergyWarning, drugKey } from "../data/rules";
import { useMedicines, useStore } from "../state/store";
import { Button, cx, inputClass } from "./ui";

const FIELDS = [
  ["name", "Medicine and strength"],
  ["dose", "Dose"],
  ["timing", "When"],
  ["duration", "For how long"],
] as const;

export function DraftCheck({ draft }: { draft: Draft }) {
  const { act, toast, user } = useStore();
  const active = useMedicines(draft.elder);
  const elder = ELDERS[draft.elder];
  const [medicines, setMedicines] = useState(() => draft.medicines.map((m) => ({ ...m, keep: true })));
  const [instructions, setInstructions] = useState(() => draft.instructions.map((i) => ({ ...i, keep: true })));
  const [checked, setChecked] = useState(false);
  const [allergyChecked, setAllergyChecked] = useState(false);

  const keptMedicines = medicines.filter((m) => m.keep);
  const keptInstructions = instructions.filter((i) => i.keep);
  const incomplete = keptMedicines.some((m) => !m.name.trim() || !m.dose.trim() || !m.timing.trim()) || keptInstructions.some((i) => !i.text.trim() || !i.due);
  const nothing = keptMedicines.length + keptInstructions.length === 0;
  const clashes = keptMedicines.filter((m) => allergyWarning(m.name, elder.allergies));

  const editMedicine = (index: number, change: Partial<DraftMedicine & { keep: boolean }>) => {
    setChecked(false); // an edit after ticking the box needs a fresh tick
    setAllergyChecked(false);
    setMedicines((all) => all.map((m, i) => (i === index ? { ...m, ...change } : m)));
  };
  const editInstruction = (index: number, change: Partial<DraftInstruction & { keep: boolean }>) => {
    setChecked(false);
    setInstructions((all) => all.map((line, i) => (i === index ? { ...line, ...change } : line)));
  };

  return (
    <article className="border-t border-line p-4 sm:p-6">
      <h3 className="font-bold">
        {elder.name}: prescription {draft.date ? `of ${dayMonth(draft.date)}` : "(date not read)"}
        {draft.doctor && `, ${draft.doctor}`}
      </h3>
      {draft.patientName && <p className="text-sm text-mauve">Name on the paper: {draft.patientName}</p>}
      {elder.allergies.length > 0 && <p className="text-sm font-bold text-rose">Allergies: {elder.allergies.join(", ")}</p>}

      <div className="mt-3 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <figure className="rounded-paper border border-line bg-sand p-3 md:sticky md:top-3">
          {draft.image ? (
            <img src={draft.image} alt="Uploaded prescription" className="max-h-[70dvh] w-full object-contain" />
          ) : (
            <p className="font-voice text-lg leading-relaxed break-words italic">
              {draft.medicines.map((m) => (
                <span key={m.written || m.name} className="block">
                  {m.written || m.name}
                </span>
              ))}
            </p>
          )}
          <figcaption className="mt-2 text-xs text-mauve">
            {draft.image ? "The uploaded page." : "Typed stand-in: there is no picture for this one."}
          </figcaption>
        </figure>

        <div className="min-w-0">
          {draft.handwritten && (
            <p className="mb-3 rounded-control border border-amber bg-amber-tint/50 p-3 text-sm">
              <strong>Handwritten prescription.</strong> Software misreads handwriting more often than print. Read each medicine and dose from the page, not
              from the draft.
            </p>
          )}
          {draft.warnings.length > 0 && (
            <ul className="mb-3 list-disc pl-5 text-sm text-amber-ink">
              {draft.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}

          {medicines.map((m, i) => {
            const allergy = allergyWarning(m.name, elder.allergies);
            const already = active.find((x) => drugKey(x.name) === drugKey(m.name));
            return (
              <fieldset key={i} className={cx("mb-3 rounded-control border p-3", m.unclear || allergy ? "border-amber" : "border-line")}>
                <legend className="px-1 text-sm font-semibold">Medicine {i + 1}</legend>
                {m.written && <p className="mb-2 text-xs break-words text-mauve">Read from the paper: {m.written}</p>}
                {allergy && <p className="mb-2 text-sm font-bold text-rose">{allergy}</p>}
                {m.unclear && <p className="mb-2 text-sm font-semibold text-amber-ink">Marked hard to read.</p>}
                {already && m.keep && (
                  <p className="mb-2 text-xs text-mauve">
                    Replaces on the list: {already.name}, {already.timing.toLowerCase()}.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {FIELDS.map(([field, label]) => (
                    <label key={field} className="block text-xs font-semibold">
                      {label}
                      <input
                        className={`${inputClass} mt-0.5 !text-sm font-normal`}
                        disabled={!m.keep}
                        value={m[field]}
                        onChange={(e) => editMedicine(i, { [field]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <label className="mt-2 flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-plum" checked={!m.keep} onChange={(e) => editMedicine(i, { keep: !e.target.checked })} />
                  Leave this one out
                </label>
              </fieldset>
            );
          })}

          {instructions.map((line, i) => (
            <fieldset key={i} className="mb-3 rounded-control border border-line p-3">
              <legend className="px-1 text-sm font-semibold">Instruction {i + 1}</legend>
              <label className="block text-xs font-semibold">
                What to do
                <textarea
                  rows={2}
                  className={`${inputClass} mt-0.5 py-2 !text-sm font-normal`}
                  disabled={!line.keep}
                  value={line.text}
                  onChange={(e) => editInstruction(i, { text: e.target.value })}
                />
              </label>
              <label className="mt-2 block text-xs font-semibold">
                Due
                <input
                  type="date"
                  min={TODAY}
                  className={`${inputClass} mt-0.5 !text-sm font-normal`}
                  disabled={!line.keep}
                  value={line.due}
                  onChange={(e) => editInstruction(i, { due: e.target.value })}
                />
              </label>
              <label className="mt-2 flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-plum" checked={!line.keep} onChange={(e) => editInstruction(i, { keep: !e.target.checked })} />
                Leave this one out
              </label>
            </fieldset>
          ))}

          {incomplete && (
            <p className="mb-2 text-sm font-semibold text-rose">
              Fill in the name, dose and timing of each medicine you keep, and a date for each instruction.
            </p>
          )}
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-plum" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I am{" "}
            {user?.name ?? PEOPLE.lead.name} and I have checked every name, dose and timing against the paper.
          </label>
          {clashes.length > 0 && (
            <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-control bg-rose-tint p-3 text-sm font-semibold">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-plum"
                checked={allergyChecked}
                onChange={(e) => setAllergyChecked(e.target.checked)}
              />
              {clashes.map((m) => m.name).join(", ")} may clash with the recorded allergy. I have confirmed with the prescribing doctor that it should be taken.
              Otherwise, leave it out.
            </label>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              disabled={!checked || incomplete || nothing || (clashes.length > 0 && !allergyChecked)}
              onClick={async () => {
                const done = await act("draft.confirm", {
                  id: draft.id,
                  medicines: keptMedicines.map(({ keep: _, ...m }) => m),
                  instructions: keptInstructions.map(({ keep: _, ...line }) => line),
                  checked,
                  allergyChecked,
                });
                if (done) toast("Confirmed. Medicines are on the list; instructions are now care items.");
              }}
            >
              Confirm
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (await act("draft.discard", { id: draft.id })) toast("Draft discarded. Nothing changed on the medicine list.");
              }}
            >
              Discard draft
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
