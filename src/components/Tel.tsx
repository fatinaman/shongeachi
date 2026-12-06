/*
  Phone numbers. On a phone or tablet a number is a link that starts the call; on a computer,
  which usually can't make the call, it stays plain text that can be copied. Call buttons
  (`CallLink`) always dial: they are only shown where calling is the point.
*/
import { useSyncExternalStore, type ReactNode } from "react";
import { cx } from "./ui";

/** "tel:+8801396203929" from "+880 1396-203929". */
export const telHref = (number: string) => `tel:${number.replace(/[^\d+]/g, "")}`;

/** A WhatsApp chat with this number, "https://wa.me/8801396203929". */
export const whatsAppHref = (number: string) => `https://wa.me/${number.replace(/\D/g, "")}`;

/** The first phone number in a line of text, like "Partner ambulance service, +880 1793-602588". */
export const numberIn = (text: string) => text.match(/\+?\d[\d\s()-]{1,18}\d/)?.[0] ?? "";

const touch = typeof window !== "undefined" ? window.matchMedia("(pointer: coarse)") : null;

/** True on a phone or tablet: a device that can usually make the call. */
export function useCanCall() {
  return useSyncExternalStore(
    (changed) => {
      touch?.addEventListener("change", changed);
      return () => touch?.removeEventListener("change", changed);
    },
    () => touch?.matches ?? false,
    () => false,
  );
}

/** A phone number: tap to call on a phone, plain text on a computer. */
export function Tel({ number, className }: { number: string; className?: string }) {
  const canCall = useCanCall();
  if (!number) return null;
  if (!canCall) return <span className={cx("tnum whitespace-nowrap", className)}>{number}</span>;
  return (
    <a href={telHref(number)} className={cx("tnum font-semibold whitespace-nowrap text-plum underline underline-offset-2", className)}>
      {number}
    </a>
  );
}

/** "Name, where, number" with the number tappable. Empty when there is no name. */
export function Contact({ c }: { c: { name: string; phone: string; where?: string } }) {
  if (!c.name) return null;
  return (
    <>
      <span>{[c.name, c.where].filter(Boolean).join(", ")}</span>
      {c.phone && (
        <>
          , <Tel number={c.phone} />
        </>
      )}
    </>
  );
}

/** A line of text with the phone number in it tappable: "Partner ambulance service, +880 …". */
export function WithTel({ text }: { text: string }) {
  const number = numberIn(text);
  if (!number) return <>{text}</>;
  const [before, after] = [text.slice(0, text.indexOf(number)), text.slice(text.indexOf(number) + number.length)];
  return (
    <>
      {before && <span>{before.replace(/,\s*$/, "")}</span>}
      {before && ", "}
      <Tel number={number} />
      {after}
    </>
  );
}

/** A link that starts a call, shaped like a button. */
export function CallLink({ number, className, children, label }: { number: string; className?: string; children: ReactNode; label?: string }) {
  return (
    <a href={telHref(number)} aria-label={label} className={className}>
      {children}
    </a>
  );
}
