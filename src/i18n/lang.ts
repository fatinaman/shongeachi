/* Which language the screens are showing. Pure: the server imports format.ts, which reads this. */
export type Lang = "en" | "bn";

let current: Lang = "en";

export const getLang = (): Lang => current;
export const setLangValue = (lang: Lang) => {
  current = lang;
};

export const bnDigits = (text: string) => text.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

/** "সকাল ৯:১৪" from a 24-hour clock. Bangla names the part of the day instead of am and pm. */
export function bnClock(hour: number, minute: string): string {
  const part = hour < 4 ? "রাত" : hour < 6 ? "ভোর" : hour < 12 ? "সকাল" : hour < 15 ? "দুপুর" : hour < 18 ? "বিকাল" : hour < 20 ? "সন্ধ্যা" : "রাত";
  return `${part} ${bnDigits(`${hour % 12 || 12}:${minute}`)}`;
}
