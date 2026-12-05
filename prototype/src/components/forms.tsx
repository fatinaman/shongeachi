/* Form pieces for the longer public forms (booking care, applying to be a companion). */
import { useId, type ReactNode } from "react";
import { cx, Field, inputClass } from "./ui";

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="grid grid-cols-1 gap-4 border-t border-line pt-5 first:border-t-0 first:pt-0 sm:grid-cols-2">
      <legend className="contents">
        <span className="block text-lg font-bold sm:col-span-2">{title}</span>
      </legend>
      {hint && <p className="-mt-2 text-sm text-mauve sm:col-span-2">{hint}</p>}
      {children}
    </fieldset>
  );
}

export function Text({
  label,
  value,
  onChange,
  hint,
  type = "text",
  autoComplete = "off",
  wide,
  inputMode,
  max,
  min,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  type?: string;
  autoComplete?: string;
  wide?: boolean;
  inputMode?: "numeric" | "tel" | "email";
  max?: string;
  min?: string;
}) {
  return (
    <Field label={label} hint={hint} className={wide ? "sm:col-span-2" : undefined}>
      {(id, describedBy) => (
        <input
          id={id}
          aria-describedby={describedBy}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          max={max}
          min={min}
          className={inputClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

export function LongText({
  label,
  value,
  onChange,
  hint,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  rows?: number;
}) {
  return (
    <Field label={label} hint={hint} className="sm:col-span-2">
      {(id, describedBy) => (
        <textarea
          id={id}
          aria-describedby={describedBy}
          rows={rows}
          className={`${inputClass} py-2`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

export function Choice({
  label,
  value,
  onChange,
  options,
  hint,
  wide,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly (string | { value: string; label: string })[];
  hint?: string;
  wide?: boolean;
}) {
  return (
    <Field label={label} hint={hint} className={wide ? "sm:col-span-2" : undefined}>
      {(id, describedBy) => (
        <select id={id} aria-describedby={describedBy} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) =>
            typeof o === "string" ? (
              <option key={o} value={o}>
                {o}
              </option>
            ) : (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ),
          )}
        </select>
      )}
    </Field>
  );
}

/** Tick boxes: any number of the options. */
export function Ticks({
  label,
  options,
  value,
  onChange,
  hint,
}: {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (v: string[]) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <fieldset className="sm:col-span-2" aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      {hint && (
        <p id={`${id}-hint`} className="mb-2 text-xs text-mauve">
          {hint}
        </p>
      )}
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
        {options.map((o) => (
          <Tick key={o} label={o} checked={value.includes(o)} onChange={(on) => onChange(on ? [...value, o] : value.filter((v) => v !== o))} />
        ))}
      </div>
    </fieldset>
  );
}

export function Tick({
  label,
  checked,
  onChange,
  hint,
  className,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={cx("flex min-h-11 cursor-pointer items-start gap-3 py-1.5", className)}>
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-plum" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-mauve">{hint}</span>}
      </span>
    </label>
  );
}

export function FormError({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-sm font-semibold text-rose">
      {text}
    </p>
  );
}
