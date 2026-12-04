/** @jsxImportSource react */
// The logo is never translated.
import { cx } from "./ui";

/** The wordmark from the sample frontend: "shongeach\u0131" with an amber dot in place of the tittle. */
export function Logo({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return (
    <span className={cx("inline-block", className)}>
      <span
        aria-hidden
        className={cx("relative inline-block font-display text-[1.75rem] font-bold leading-[normal]", onDark ? "text-cream" : "text-plum")}
      >
        shongeachı
        <i className="absolute top-[0.27em] right-[0.025em] size-[0.2em] rounded-full bg-amber" />
      </span>
      <span className="sr-only">Shongeachi</span>
    </span>
  );
}
