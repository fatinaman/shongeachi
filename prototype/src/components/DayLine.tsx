/*
  The day line: the one signature element of the interface.
  One Dhaka day on top, the same instants in the family member's city underneath,
  shaded by local night and daylight. It answers "is she awake, and what has happened?"
*/
import { Check, Phone, Briefcase } from "lucide-react";
import { TODAY } from "../data/seed";
import { atDhaka, cityById, hoursFromDhaka, time, weekday, type CityId } from "../lib/format";
import { cx } from "./ui";

export interface DayEvent {
  at: string; // Dhaka "HH:MM"
  label: string;
  kind: "check" | "task" | "pending";
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const pct = (mins: number) => `${(mins / 1440) * 100}%`;

function shade(localHour: number) {
  const h = ((localHour % 24) + 24) % 24;
  if (h >= 20 || h < 5) return "bg-plum";
  if (h < 7 || h >= 18) return "bg-plum-mid";
  return "bg-amber-pale";
}

function hourLabel(h: number) {
  const n = ((Math.floor(h) % 24) + 24) % 24;
  if (n === 0) return "12 am";
  if (n === 12) return "12 pm";
  return n < 12 ? `${n} am` : `${n - 12} pm`;
}

export function DayLine({
  city,
  now,
  events,
  goodCall = ["18:00", "20:00"],
}: {
  city: CityId;
  now: Date;
  events: DayEvent[];
  goodCall?: [string, string];
}) {
  const { label: cityName, tz } = cityById(city);
  const offset = hoursFromDhaka(tz, now);
  const nowMins = Math.round((now.getTime() - atDhaka(TODAY).getTime()) / 60000);
  // Where local midnight falls on the Dhaka day, as a share of the strip.
  const midnight = ((((-offset % 24) + 24) % 24) * 60);
  const startDay = weekday(atDhaka(TODAY), tz);
  const endDay = weekday(atDhaka(TODAY, "23:59"), tz);

  const rows = [
    { name: "Dhaka", who: "your parents", shift: 0, clock: `${weekday(now)} ${time(now)}` },
    { name: cityName, who: "you", shift: offset, clock: `${weekday(now, tz)} ${time(now, tz)}` },
  ];

  const callStart = atDhaka(TODAY, goodCall[0]);
  const callEnd = atDhaka(TODAY, goodCall[1]);
  const callText = `${time(callStart)} to ${time(callEnd)} in Dhaka, which is ${time(callStart, tz)} to ${time(callEnd, tz)} for you`;

  return (
    <figure>
      <figcaption className="sr-only">
        Dhaka time compared with {cityName}. It is {rows[0].clock} in Dhaka and {rows[1].clock} in {cityName}. A good time to call is {callText}.
      </figcaption>

      <div aria-hidden className="relative">
        {rows.map((row, index) => (
          <div key={row.name} className={index ? "mt-1" : undefined}>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold">
                {row.name}
                <span className="font-normal text-mauve">, {row.who}</span>
              </span>
              <span className="tnum text-sm font-semibold">{row.clock}</span>
            </div>
            <div className="relative">
              <div className="flex h-9 overflow-hidden rounded-[0.4375rem]">
                {HOURS.map((h) => (
                  <span key={h} className={cx("flex-1", shade(h + row.shift))} />
                ))}
              </div>
              {index === 0 &&
                events.map((e) => (
                  <span
                    key={e.at + e.label}
                    style={{ left: pct(minutes(e.at)) }}
                    className={cx(
                      "absolute top-1/2 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center border-2 border-white shadow-[0_1px_4px_rgb(0_0_0/0.35)]",
                      e.kind === "check" && "rounded-full bg-leaf text-white",
                      e.kind === "pending" && "rounded-full bg-white text-ink",
                      e.kind === "task" && "rounded-[0.3rem] bg-white text-plum",
                    )}
                  >
                    {e.kind === "check" && <Check className="size-3.5" strokeWidth={3.5} />}
                    {e.kind === "pending" && <Phone className="size-3" strokeWidth={2.8} />}
                    {e.kind === "task" && <Briefcase className="size-3" strokeWidth={2.8} />}
                  </span>
                ))}
              {index === 1 && midnight > 0 && (
                <span style={{ left: pct(midnight) }} className="absolute inset-y-0 border-l-2 border-dashed border-white/90" />
              )}
            </div>
            <div className="tnum relative mt-1 h-4 text-2xs text-mauve">
              {[0, 6, 12, 18].map((h) => (
                <span key={h} style={{ left: pct(h * 60) }} className="absolute">
                  {hourLabel(h + row.shift)}
                </span>
              ))}
            </div>
            {index === 1 && startDay !== endDay && (
              <div className="relative h-4 text-2xs font-semibold">
                <span className="absolute left-0">{startDay}</span>
                <span style={{ left: pct(midnight) }} className="absolute pl-1">
                  {endDay}
                </span>
              </div>
            )}
            {index === 0 && (
              <div className="relative my-1 h-6">
                <span
                  style={{ left: pct(minutes(goodCall[0])), width: pct(minutes(goodCall[1]) - minutes(goodCall[0])) }}
                  className="absolute top-1 h-2 rounded-full bg-leaf"
                />
                <span
                  style={{ right: pct(1440 - minutes(goodCall[1])) }}
                  className="absolute top-2.5 text-2xs font-semibold whitespace-nowrap text-leaf"
                >
                  Good time to call
                </span>
              </div>
            )}
          </div>
        ))}

        {/* "Now" runs through both rows because it is the same instant. */}
        <span style={{ left: pct(nowMins) }} className="pointer-events-none absolute top-6 bottom-8 w-0.5 -translate-x-1/2 bg-rose">
          <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-rose" />
        </span>
      </div>

      <ul className="mt-3 divide-y divide-line border-t border-line text-sm">
        {events.map((e) => {
          const at = atDhaka(TODAY, e.at);
          return (
            <li key={e.at + e.label} className="flex items-baseline justify-between gap-3 py-2">
              <span>{e.label}</span>
              <span className="tnum shrink-0 text-right text-mauve">
                {time(at)} <span className="max-sm:block max-sm:text-xs">({time(at, tz)} for you)</span>
              </span>
            </li>
          );
        })}
        <li className="py-2 text-mauve">
          <span className="font-semibold text-leaf">Good time to call:</span> {callText}.
        </li>
      </ul>
    </figure>
  );
}
