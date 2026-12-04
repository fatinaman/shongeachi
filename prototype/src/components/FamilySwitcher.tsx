/*
  Which family is open. Staff work with many families, one at a time; a family member may belong
  to more than one. Everything on the screen below is for the family chosen here.
*/
import { useState } from "react";
import { useStore } from "../state/store";
import { cx } from "./ui";

export function FamilySwitcher({ className }: { className?: string }) {
  const { state, selectFamily } = useStore();
  const [busy, setBusy] = useState(false);
  if (state.families.length < 2) return null;

  return (
    <label className={cx("flex items-center gap-2 text-sm", className)}>
      <span className="font-semibold">Family</span>
      <select
        value={state.familyId ?? ""}
        disabled={busy}
        onChange={async (e) => {
          setBusy(true);
          await selectFamily(e.target.value);
          setBusy(false);
        }}
        className="min-h-10 max-w-56 rounded-control border border-line-strong bg-white px-2 font-semibold text-ink disabled:opacity-60"
      >
        {state.families.map((f) => (
          <option key={f.id} value={f.id}>
            {f.area ? `${f.name}, ${f.area}` : f.name}
          </option>
        ))}
      </select>
    </label>
  );
}
