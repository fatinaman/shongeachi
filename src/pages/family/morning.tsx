/* Everything the family sees about Amma's morning call, shared by Today and Morning call. */
import { Phone } from "lucide-react";
import { buttonClass, NotEmergency, Panel, Status, ToneDot, type Tone } from "../../components/ui";
import { CallLink } from "../../components/Tel";
import { ELDERS, PEOPLE, TODAY } from "../../data/seed";
import { atDhaka, time } from "../../lib/format";
import { useStore } from "../../state/store";

export function useAmmaCheck(): { tone: Tone; title: string; detail: string; label: string } {
  const { state } = useStore();
  const at = (t: string) => time(atDhaka(TODAY, t));
  const closed = state.deskClosed.missed;
  switch (state.check) {
    case "received":
      return { tone: "ok", label: "Received", title: `Amma called at ${at("07:52")}`, detail: "Her missed call came in before the 9:00 deadline." };
    case "waiting":
      return {
        tone: "wait",
        label: "Not yet",
        title: "Amma has not called yet",
        detail: "That is normal at this hour. Deadline 9:00, then 30 minutes of grace.",
      };
    case "missed":
      return closed
        ? { tone: "ok", label: "Resolved", title: "Missed call, followed up", detail: closed }
        : {
            tone: "late",
            label: "No call",
            title: "No call from Amma this morning",
            detail: "We are following up now. This does not yet mean something is wrong.",
          };
    case "unknown":
      return {
        tone: "unknown",
        label: "Unknown",
        title: "We can't tell this morning",
        detail: "Our phone service has been down since 6:50. This is our fault and says nothing about Amma, so we have raised no alarm.",
      };
  }
}

const first = (name: string) => name.split(" ")[0];

/** The steps after a missed call, with the open family's own people. */
export const followUp = () => [
  { key: "reminder", time: "09:31", who: "Reminder call to Amma", result: "No answer" },
  // FR-29: only a neighbour who agreed is asked.
  ...(PEOPLE.neighbour.agreed ? [{ key: "neighbour", time: "09:36", who: `Asked ${PEOPLE.neighbour.name} to look in`, result: "Waiting for them" }] : []),
  {
    key: "family",
    time: "09:40",
    who: `Told you and ${first(PEOPLE.son.name)}`,
    staffWho: `Told ${first(PEOPLE.daughter.name)} and ${first(PEOPLE.son.name)}`,
    result: "Sent on WhatsApp and SMS",
  },
  { key: "desk", time: "09:45", who: "Desk (Imran) took over", result: "Staying on it until closed" },
];

export function MissedAlert() {
  const { state } = useStore();
  if (state.check !== "missed" || state.deskClosed.missed) return null;
  const results = state.deskResults.missed ?? [];
  return (
    <Panel className="border-2 !border-rose p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <ToneDot tone="late" />
        <div className="min-w-0">
          <h2 className="display text-xl">Amma hasn't called. We are checking.</h2>
          <p className="text-sm text-mauve">Nothing is confirmed either way yet.</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {PEOPLE.neighbour.phone && (
          <CallLink number={PEOPLE.neighbour.phone} className={buttonClass()}>
            <Phone aria-hidden className="size-4" /> <span>{`Call ${first(PEOPLE.neighbour.name)} next door`}</span>
          </CallLink>
        )}
        {ELDERS.amma.phone && (
          <CallLink number={ELDERS.amma.phone} className={buttonClass("secondary")}>
            Call Amma
          </CallLink>
        )}
        <CallLink number={PEOPLE.desk.phone} className={buttonClass("secondary")}>
          Call the desk
        </CallLink>
      </div>
      <ol className="mt-4 space-y-2 border-t border-line pt-3">
        {followUp().map((s) => (
          <li key={s.key} className="grid grid-cols-[4.5rem_1fr] gap-2 text-sm">
            <span className="tnum text-mauve">{time(atDhaka(TODAY, s.time))}</span>
            <span>
              {s.who}
              <span className="block text-xs text-mauve">{s.result}</span>
            </span>
          </li>
        ))}
        {results.map((r, i) => (
          <li key={`${r}-${i}`} className="grid grid-cols-[4.5rem_1fr] gap-2 text-sm font-semibold">
            <span className="tnum text-mauve">Now</span>
            <span>Desk: {r}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 border-t border-line pt-3 text-sm text-mauve">
        Abba has no morning call by his own choice, so we are not reading anything into his silence.
      </p>
      <NotEmergency className="mt-2" />
    </Panel>
  );
}

export function MorningStatus() {
  const amma = useAmmaCheck();
  return (
    <Panel aria-label="Morning call">
      <div className="flex items-start gap-3 px-4 py-3 sm:px-6 sm:py-5">
        <ToneDot tone={amma.tone} size="lg" />
        <div className="min-w-0">
          <p className="display text-xl sm:text-2xl">{amma.title}</p>
          <p className="text-sm text-mauve">{amma.detail}</p>
          <p className="sr-only">Status: {amma.label}</p>
        </div>
      </div>
      <div className="flex items-start justify-between gap-3 border-t border-line px-4 py-2.5 sm:px-6 sm:py-3">
        <p className="text-sm">
          <span className="font-semibold">Abba has no morning call.</span>{" "}
          <span className="text-mauve">That is his choice, so his silence is not watched.</span>
        </p>
        <Status tone="off" className="mt-0.5 max-sm:hidden">
          Not watched
        </Status>
      </div>
      <NotEmergency className="border-t border-line px-4 py-1.5 sm:px-6 sm:py-2" />
    </Panel>
  );
}
