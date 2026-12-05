import { AlertTriangle, Check, CircleHelp, Minus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button, cx, Field, inputClass, NotEmergency, PageHeader, Panel, PanelHeader, Segmented } from "../../components/ui";
import { CHECK_EXCEPTIONS, CHECK_TIMES, PEOPLE, TODAY } from "../../data/seed";
import { atDhaka, dayLong, dayMonth, time } from "../../lib/format";
import { useStore } from "../../state/store";
import { MissedAlert, MorningStatus } from "./morning";

type DayState = "received" | "missed" | "skipped" | "unknown" | "future" | "waiting";

const LOOK: Record<DayState, { label: string; cls: string; Icon?: typeof Check }> = {
  received: { label: "Called", cls: "bg-leaf-tint text-leaf", Icon: Check },
  missed: { label: "No call, followed up", cls: "bg-rose-tint text-rose", Icon: AlertTriangle },
  skipped: { label: "Paused", cls: "bg-sand-deep text-mauve", Icon: Minus },
  unknown: { label: "Unknown, our fault", cls: "border border-dashed border-line-strong text-ink", Icon: CircleHelp },
  waiting: { label: "Not yet", cls: "border-2 border-plum text-plum" },
  future: { label: "Not due yet", cls: "text-mauve" },
};

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function CheckInPage() {
  const { state, act, toast } = useStore();
  const [month, setMonth] = useState<"2026-11" | "2026-12">("2026-12");
  const [picked, setPicked] = useState(TODAY);
  const [deadline, setDeadline] = useState(state.deadline);
  const [grace, setGrace] = useState(state.grace);
  const [days, setDays] = useState(state.activeDays);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const saved = `${state.deadline}|${state.grace}|${state.activeDays.join()}`;
  useEffect(() => {
    setDeadline(state.deadline);
    setGrace(state.grace);
    setDays(state.activeDays);
  }, [saved]);

  const dayState = (date: string): DayState => {
    if (date > TODAY) return state.pauses.some((p) => date >= p.from && date <= p.to) ? "skipped" : "future";
    if (date === TODAY) return state.check === "received" ? "received" : state.check;
    if (state.pauses.some((p) => date >= p.from && date <= p.to)) return "skipped";
    return CHECK_EXCEPTIONS[date]?.state ?? "received";
  };

  const dayNote = (date: string) => {
    const s = dayState(date);
    if (date === TODAY) {
      if (s === "missed" && state.deskClosed.missed) return `No call. Followed up and closed: ${state.deskClosed.missed}`;
      return {
        received: "She called at 7:52 am.",
        waiting: "Not called yet. The deadline has not passed.",
        missed: "No call. We are following up.",
        unknown: "Our phone service is down, so we can't tell.",
        skipped: "Paused.",
        future: "",
      }[s];
    }
    if (CHECK_EXCEPTIONS[date]) return CHECK_EXCEPTIONS[date].note;
    if (s === "skipped") return "Paused.";
    if (s === "future") return "Not due yet.";
    return `She called at ${CHECK_TIMES[Number(date.slice(8)) % CHECK_TIMES.length]} am.`;
  };

  const count = month === "2026-11" ? 30 : 31;
  const dates = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const lead = new Date(`${month}-01T12:00:00Z`).getUTCDay();
  const expected = dates.filter((d) => d <= TODAY && ["received", "missed"].includes(dayState(d)));
  const called = expected.filter((d) => dayState(d) === "received").length;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await act("checkin.save", { deadline, grace, activeDays: days })) toast("Saved. The change starts tomorrow, and Rumana will tell Amma.");
  };

  const addPause = async (e: FormEvent) => {
    e.preventDefault();
    if (!from || !to) return setError("Choose both dates.");
    if (from < TODAY) return setError("A pause can't start in the past.");
    if (to < from) return setError("The end date is before the start date.");
    if (!(await act("pause.add", { from, to, reason }))) return;
    setFrom("");
    setTo("");
    setReason("");
    setError("");
    toast("Pause added. No call is expected on those days.");
  };

  const followStart = (() => {
    const [h, m] = state.deadline.split(":").map(Number);
    const total = h * 60 + m + state.grace;
    return time(atDhaka(TODAY, `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`));
  })();

  return (
    <>
      <PageHeader title="Morning call">Amma gives a missed call each morning. We reject it, so it costs her nothing. If it doesn't come, we notice.</PageHeader>

      <div className="space-y-4 lg:space-y-6">
        <MissedAlert />
        {!(state.check === "missed" && !state.deskClosed.missed) && <MorningStatus />}

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6">
          <Panel className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="display text-lg">Her mornings</h2>
              <Segmented
                label="Month"
                value={month}
                onChange={(m) => {
                  setMonth(m);
                  setPicked(m === "2026-12" ? TODAY : "2026-11-30");
                }}
                options={[
                  { value: "2026-11", label: "November" },
                  { value: "2026-12", label: "December" },
                ]}
              />
            </div>
            <p className="mb-3 text-sm text-mauve">
              Called on {called} of {expected.length} expected mornings.
            </p>
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEK.map((d) => (
                <span key={d} aria-hidden className="text-2xs font-semibold text-mauve">
                  {d}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`blank-${i}`} />
              ))}
              {dates.map((d) => {
                const s = dayState(d);
                const { cls, Icon, label } = LOOK[s];
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setPicked(d)}
                    aria-pressed={picked === d}
                    aria-label={`${dayLong(d)}: ${label}`}
                    className={cx(
                      "flex aspect-square min-h-10 flex-col items-center justify-center rounded-control",
                      cls,
                      picked === d && "ring-2 ring-ink ring-offset-1",
                    )}
                  >
                    <span className="tnum text-xs leading-none font-semibold">{Number(d.slice(8))}</span>
                    {Icon && <Icon aria-hidden className="mt-0.5 size-3" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 rounded-control bg-sand px-3 py-2 text-sm" aria-live="polite">
              <strong>{dayLong(picked)}.</strong> {dayNote(picked)}
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {(["received", "missed", "skipped", "unknown"] as DayState[]).map((s) => {
                const { cls, Icon, label } = LOOK[s];
                return (
                  <li key={s} className="flex items-center gap-1.5">
                    <span className={cx("grid size-5 place-items-center rounded-[0.3rem]", cls)}>
                      {Icon && <Icon aria-hidden className="size-3" strokeWidth={3} />}
                    </span>
                    {label}
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel className="p-4 sm:p-5">
            <h2 className="display text-lg">If no call comes</h2>
            <p className="mt-1 text-sm text-mauve">Starts at {followStart} Dhaka time, in this order. Each step is recorded.</p>
            <ol className="mt-3 space-y-3">
              {[
                ["A reminder call to Amma", "Automated, in Bangla"],
                // FR-29: a neighbour only if they agreed.
                ...(PEOPLE.neighbour.agreed
                  ? [[PEOPLE.neighbour.name, `${PEOPLE.neighbour.where}. Agreed on ${dayMonth(PEOPLE.neighbour.agreed)} to look in.`]]
                  : []),
                [`You and ${PEOPLE.son.name.split(" ")[0]}`, "WhatsApp and SMS"],
                ["Our desk", "A person stays on it until it is closed"],
              ].map(([who, how], i) => (
                <li key={who} className="flex gap-3">
                  <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-plum text-sm font-bold text-white">{i + 1}</span>
                  <span>
                    <span className="block font-semibold">{who}</span>
                    <span className="block text-sm text-mauve">{how}</span>
                  </span>
                </li>
              ))}
            </ol>
            <NotEmergency className="mt-4" />
          </Panel>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-6">
          <Panel>
            <PanelHeader title="When we expect it" />
            <form onSubmit={save} className="space-y-4 px-4 pb-5 sm:px-6">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Deadline in Dhaka">
                  {(id) => <input id={id} type="time" className={inputClass} value={deadline} required onChange={(e) => setDeadline(e.target.value)} />}
                </Field>
                <Field label="Extra time">
                  {(id) => (
                    <select id={id} className={inputClass} value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
                      {[15, 30, 45, 60].map((g) => (
                        <option key={g} value={g}>
                          {g} minutes
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
              <fieldset>
                <legend className="mb-1 text-sm font-semibold">Days</legend>
                <div className="grid grid-cols-7 gap-1">
                  {WEEK.map((d, i) => (
                    <label
                      key={d}
                      className={cx(
                        "flex min-h-11 cursor-pointer items-center justify-center rounded-control border text-xs font-semibold has-focus-visible:outline-3 has-focus-visible:outline-plum",
                        days[i] ? "border-plum bg-plum text-white" : "border-line-strong text-mauve line-through",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        aria-label={DAY_NAMES[i]}
                        checked={days[i]}
                        onChange={() => setDays(days.map((v, j) => (j === i ? !v : v)))}
                      />
                      {d}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="submit">Save times</Button>
            </form>
          </Panel>

          <Panel>
            <PanelHeader title="Travel and days off" />
            <ul className="divide-y divide-line border-y border-line">
              {state.pauses.map((p, i) => (
                <li key={`${p.from}-${i}`} className="flex items-center justify-between gap-3 px-4 py-2 text-sm sm:px-6">
                  <span>
                    <span className="block font-semibold">
                      {dayMonth(p.from)} to {dayMonth(p.to)}
                    </span>
                    <span className="text-xs text-mauve">{p.reason}</span>
                  </span>
                  {p.to >= TODAY && (
                    <Button
                      variant="quiet"
                      onClick={async () => {
                        if (await act("pause.remove", { id: p.id })) toast("Pause removed.");
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <form onSubmit={addPause} noValidate className="space-y-3 px-4 py-4 sm:px-6">
              <div className="grid grid-cols-2 gap-3">
                <Field label="From">
                  {(id) => <input id={id} type="date" min={TODAY} className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)} />}
                </Field>
                <Field label="To">
                  {(id) => <input id={id} type="date" min={from || TODAY} className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} />}
                </Field>
              </div>
              <Field label="Reason (optional)">
                {(id) => <input id={id} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />}
              </Field>
              {error && (
                <p role="alert" className="text-sm font-semibold text-rose">
                  {error}
                </p>
              )}
              <Button type="submit" variant="secondary">
                Add pause
              </Button>
            </form>
          </Panel>
        </div>

        <Panel className="p-4 sm:p-6">
          <h2 className="display text-lg">Why Abba has no morning call</h2>
          <p className="mt-1 max-w-[65ch] text-sm">
            Each parent chooses how much to do, and gets the same care either way. Abba chose level 1 of 5: he does nothing, and we reach him by visits and
            calls from a person. Between those, his silence is not watched. We review this with him every three months.
          </p>
        </Panel>
      </div>
    </>
  );
}
