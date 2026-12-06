/* Shared building blocks. Everything visual that repeats lives here. */
import {
  AlertTriangle,
  Check,
  CircleDashed,
  CircleHelp,
  Clock3,
  EyeOff,
  Hourglass,
  Minus,
  X,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { useStore } from "../state/store";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ---------- Buttons ---------- */

type Variant = "primary" | "secondary" | "quiet" | "danger" | "onDark" | "onDarkQuiet";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-amber text-ink shadow-[0_6px_16px_-6px_rgb(102_64_30/0.35)] hover:brightness-105",
  secondary: "bg-white text-plum border border-plum/40 hover:border-plum hover:bg-sand-deep",
  quiet: "text-plum underline-offset-4 hover:underline",
  danger: "bg-white text-rose border border-rose/45 hover:bg-rose-tint",
  onDark: "bg-amber text-ink hover:bg-amber-light",
  onDarkQuiet: "text-white border border-white/40 hover:bg-white/10",
};

const sizes: Record<Size, string> = {
  sm: "min-h-10 px-3 text-sm",
  md: "min-h-11 px-4 text-sm",
  lg: "min-h-13 px-6 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors",
    "disabled:opacity-45 disabled:pointer-events-none",
    variants[variant],
    variant === "quiet" ? "min-h-10 text-sm" : sizes[size],
    extra,
  );
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}

export function ButtonLink({
  variant,
  size,
  className,
  ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, typeof className === "string" ? className : undefined)} {...rest} />;
}

/* ---------- Status: always icon + words, never colour alone (UI-06) ---------- */

export type Tone = "ok" | "action" | "late" | "wait" | "unknown" | "off" | "private";

const tones: Record<Tone, { cls: string; Icon: typeof Check }> = {
  ok: { cls: "bg-leaf-tint text-leaf", Icon: Check },
  action: { cls: "bg-amber-tint text-amber-ink", Icon: Hourglass },
  late: { cls: "bg-rose-tint text-rose", Icon: AlertTriangle },
  wait: { cls: "bg-plum-tint text-plum", Icon: Clock3 },
  unknown: { cls: "bg-sand-deep text-ink border border-dashed border-line-strong", Icon: CircleHelp },
  off: { cls: "bg-sand-deep text-mauve", Icon: Minus },
  private: { cls: "bg-sand-deep text-mauve", Icon: EyeOff },
};

export function Status({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  const { cls, Icon } = tones[tone];
  return (
    <span className={cx("inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full py-1 pr-2.5 pl-2 text-xs font-semibold", cls, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={2.5} />
      {children}
    </span>
  );
}

export function ToneDot({ tone, size = "md" }: { tone: Tone; size?: "md" | "lg" }) {
  const { cls, Icon } = tones[tone];
  return (
    <span
      aria-hidden
      className={cx("grid shrink-0 place-items-center rounded-full", size === "lg" ? "size-12" : "size-9", cls)}
    >
      <Icon className={size === "lg" ? "size-6" : "size-4.5"} strokeWidth={2.4} />
    </span>
  );
}

export const NotStartedIcon = CircleDashed;

/* ---------- Layout pieces ---------- */

export function Panel({ children, className, as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" } & Record<string, unknown>) {
  return (
    <Tag className={cx("rounded-panel border border-line bg-white", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function PanelHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-4 pb-2 sm:px-6 sm:pt-5">
      <h2 className="display text-lg">{title}</h2>
      {aside}
    </div>
  );
}

export function PageHeader({
  title,
  children,
  back,
  actions,
}: {
  title: string;
  children?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <header className="no-print mb-5 sm:mb-7">
      {back && (
        <Link to={back.to} className="mb-1 inline-flex min-h-10 items-center text-sm font-semibold text-plum underline underline-offset-4">
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="display text-2xl sm:text-3xl">
            {title}
          </h1>
          {children && <div className="mt-1 max-w-[62ch] text-sm text-mauve">{children}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function Avatar({ name, tone = "plum" }: { name: string; tone?: "plum" | "amber" | "leaf" }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  const cls = { plum: "bg-plum-tint text-plum", amber: "bg-amber-tint text-amber-ink", leaf: "bg-leaf-tint text-leaf" }[tone];
  return (
    <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold", cls)}>
      {initials}
    </span>
  );
}

export function Note({ children, tone = "plain", className }: { children: ReactNode; tone?: "plain" | "action" | "late"; className?: string }) {
  const cls = {
    plain: "bg-plum-tint text-ink",
    action: "bg-amber-tint text-ink",
    late: "bg-rose-tint text-ink",
  }[tone];
  return <div className={cx("rounded-control px-4 py-3 text-sm", cls, className)}>{children}</div>;
}

/** NFR-21: shown on every screen that describes check-ins. */
export function NotEmergency({ className }: { className?: string }) {
  return (
    <p className={cx("text-xs text-mauve", className)}>
      The morning call is a welfare check. It is not emergency or medical monitoring.
    </p>
  );
}

/* ---------- Forms ---------- */

export const inputClass =
  "min-h-11 w-full rounded-control border border-line-strong bg-white px-3 text-base text-ink placeholder:text-mauve/70 focus:border-plum";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  className?: string;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-mauve">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend className="sr-only">{label}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-control bg-sand-deep p-1">
        {options.map((o) => (
          <label
            key={o.value}
            className={cx(
              "flex min-h-9 cursor-pointer items-center rounded-[0.4375rem] px-2.5 text-sm font-semibold sm:px-3",
              "has-focus-visible:outline-3 has-focus-visible:outline-plum",
              value === o.value ? "bg-white text-plum shadow-[0_1px_3px_rgb(102_64_30/0.18)]" : "text-mauve hover:text-ink",
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Switch({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-mauve">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className={cx(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors peer-focus-visible:outline-3 peer-focus-visible:outline-plum",
          checked ? "bg-plum" : "bg-line-strong",
        )}
      >
        <span className={cx("absolute top-1 size-4 rounded-full bg-white transition-[left]", checked ? "left-6" : "left-1")} />
      </span>
    </label>
  );
}

/* ---------- Dialog: native <dialog>, so focus trapping and Escape come from the browser ---------- */

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={titleId}
      className="m-auto mb-0 w-full max-w-full rounded-t-panel bg-white p-0 text-ink shadow-float sm:mb-auto sm:w-[30rem] sm:rounded-panel"
    >
      {open && (
        <div className="max-h-[85dvh] overflow-y-auto p-5 sm:p-6">
          <div className="mb-3 flex items-start justify-between gap-4">
            <h2 id={titleId} className="display text-xl">
              {title}
            </h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-full hover:bg-sand-deep">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Toast() {
  const { message } = useStore();
  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-36 z-50 flex justify-center px-4 lg:bottom-8">
      {message && <p className="max-w-md rounded-control border border-white/40 bg-plum-deep px-4 py-3 text-sm font-medium text-white shadow-float">{message}</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-8 text-center sm:px-6">
      <p className="font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-mauve">{children}</p>}
    </div>
  );
}
