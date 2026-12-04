/*
  The language choice, kept in this browser. Changing it redraws every screen without
  rebuilding it, so half-filled forms keep what was typed.
*/
import { createContext, useContext } from "react";
import type { Lang } from "./lang";

export const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void }>({ lang: "en", setLang: () => {} });

export const useLang = () => useContext(LangContext);

export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  const other = lang === "en" ? "bn" : "en";
  return (
    <button
      type="button"
      lang={other}
      translate="no"
      onClick={() => setLang(other)}
      className={`min-h-10 shrink-0 rounded-full border border-plum/40 px-3 text-sm font-semibold whitespace-nowrap text-plum ${className}`}
    >
      {other === "bn" ? "বাংলা" : "English"}
    </button>
  );
}
