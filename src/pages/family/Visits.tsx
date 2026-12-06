import { ChevronRight } from "lucide-react";
import { Link, useParams } from "react-router";
import { ItemRow, PillBox, VoiceNote } from "../../components/care";
import { Avatar, buttonClass, Note, PageHeader, Panel, PanelHeader, Status, type Tone } from "../../components/ui";
import { PEOPLE, TODAY, VISITS } from "../../data/seed";
import type { Rating, Visit } from "../../data/types";
import { dayLong, dhakaStamp, stamp, time } from "../../lib/format";
import { useStore } from "../../state/store";
import { whatsAppHref } from "../../components/Tel";

const RATING: Record<Rating, { tone: Tone; label: string }> = {
  fine: { tone: "ok", label: "Fine" },
  watch: { tone: "action", label: "Watching" },
  concern: { tone: "late", label: "Concern" },
  private: { tone: "private", label: "Kept private" },
};

const clock = (v: Visit) => time(dhakaStamp(`${v.date}T${v.time}`));

export function VisitList() {
  const { state } = useStore();
  const visitSent = state.records.length > 0;
  const upcoming = VISITS.filter((v) => v.status === "scheduled").sort((a, b) => a.date.localeCompare(b.date));
  // Reports the care lead approved come first, then the earlier sample ones.
  const past = [...state.reports, ...VISITS.filter((v) => v.status !== "scheduled")];
  const voices = state.media.filter((m) => m.kind === "voice");

  return (
    <>
      <PageHeader title="Visits">Every visit keeps at least 30 minutes for unhurried conversation. Errands don't eat into it.</PageHeader>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6">
        <Panel className="min-w-0">
          <PanelHeader title="Reports" />
          <ul className="divide-y divide-line border-t border-line">
            {past.map((v) =>
              v.status === "missed" ? (
                <li key={v.id} className="px-4 py-3.5 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{dayLong(v.date)}</span>
                    <Status tone="late">We missed it</Status>
                  </div>
                  <p className="mt-1 text-sm text-mauve">{v.note} Rescheduled to the next day and one visit credited.</p>
                </li>
              ) : (
                <li key={v.id}>
                  <Link to={`/family/visits/${v.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-sand/70 sm:px-6">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{dayLong(v.date)}</span>
                      <span className="block text-sm">{v.summary}</span>
                      <span className="block text-xs text-mauve">
                        {v.carer}, {v.minutes} minutes
                      </span>
                    </span>
                    {v.checklist?.some((c) => c.rating === "concern") && <Status tone="late">Concern</Status>}
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-mauve" />
                  </Link>
                </li>
              ),
            )}
          </ul>
        </Panel>

        <div className="space-y-4 max-lg:-order-1 lg:space-y-6">
          <Panel>
            <PanelHeader title="Coming up" />
            <ul className="divide-y divide-line border-t border-line">
              {upcoming.map((v) => (
                <li key={v.id} className="px-4 py-3 sm:px-6 lg:px-4">
                  <p className="font-semibold">
                    {dayLong(v.date)}, {clock(v)}
                  </p>
                  <p className="text-sm text-mauve">
                    {v.carer}. Backup: {PEOPLE.backup.name}.
                  </p>
                  {visitSent && v.date === TODAY && (
                    <p className="text-sm font-semibold">
                      {state.reports.some((r) => r.date === TODAY) ? "Visit done. The report is under Reports." : "Visit done. The report is being checked."}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
          {voices.length > 0 && (
            <Panel>
              <PanelHeader title="Voice notes" />
              <ul className="divide-y divide-line border-t border-line">
                {voices.map((m) => (
                  <li key={m.id} className="space-y-1 px-4 py-3 sm:px-6 lg:px-4">
                    <p className="text-sm font-semibold">{m.about}</p>
                    <audio controls preload="none" src={`/api/media/${m.id}`} className="w-full" aria-label={`Voice note: ${m.about}`} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

/** The companion's number for a WhatsApp message, or the care manager's when the name is not one we know. */
const carerPhone = (name: string) =>
  (Object.values(PEOPLE) as { name: string; phone?: string }[]).find((p) => p.name === name && p.phone)?.phone ?? PEOPLE.manager.phone;

export function VisitReport() {
  const { id } = useParams();
  const { state } = useStore();
  const visit = [...state.reports, ...VISITS].find((v) => v.id === id && v.status === "done");

  if (!visit) {
    return <PageHeader title="We can't find that report" back={{ to: "/family/visits", label: "All visits" }} />;
  }
  const linked = state.items.filter((i) => visit.linked?.includes(i.id));
  // A report the care lead approved in this app (the others are the sample's).
  const approved = /^r\d+$/.test(visit.id);

  return (
    <>
      <PageHeader title={`Visit on ${dayLong(visit.date)}`} back={{ to: "/family/visits", label: "All visits" }}>
        {clock(visit)} Dhaka time, {visit.minutes} minutes. Approved and sent {stamp(visit.sentAt!)}.
      </PageHeader>

      {visit.note && <Note className="mb-4">{visit.note}</Note>}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
        <div className="min-w-0 space-y-4">
          {visit.words && (
            <Panel className="p-4 sm:p-6">
              <div className="flex items-center gap-3">
                <Avatar name={visit.words.who} tone="amber" />
                <div>
                  <h2 className="display text-lg leading-tight">From {visit.words.who}</h2>
                  <p className="text-xs text-mauve">In her own words</p>
                </div>
              </div>
              <p className="mt-3 max-w-[60ch] font-voice text-lg leading-relaxed">{visit.words.text}</p>
            </Panel>
          )}

          {visit.summary && (!visit.checklist || approved) && (
            <Panel className="p-4 sm:p-6">
              <p>{visit.summary}</p>
            </Panel>
          )}

          {visit.checklist && (
            <Panel>
              <PanelHeader title="What she checked" />
              <dl className="divide-y divide-line border-t border-line">
                {visit.checklist.map((row) => (
                  <div key={row.area} className="grid grid-cols-1 gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-start sm:px-6">
                    <dt className="font-semibold">{row.area}</dt>
                    <dd className="text-sm sm:pt-0.5">
                      {row.rating === "private"
                        ? approved
                          ? "They asked us to keep this private."
                          : "Amma asked us not to share this. The care lead can see it."
                        : row.note}
                    </dd>
                    <dd>
                      <Status tone={RATING[row.rating].tone}>{RATING[row.rating].label}</Status>
                    </dd>
                  </div>
                ))}
              </dl>
            </Panel>
          )}

          {linked.length > 0 && (
            <Panel>
              <PanelHeader title="What happens next" />
              <ul className="divide-y divide-line border-t border-line">
                {linked.map((i) => (
                  <ItemRow key={i.id} item={i} to={`/family/care/${i.id}`} />
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-4">
          {visit.audio && (
            <Panel className="p-4 sm:p-5">
              <h2 className="display mb-3 text-lg">Voice note</h2>
              <audio controls preload="none" src={`/api/media/${visit.audio}`} className="w-full" aria-label={`Voice note: ${visit.carer}`} />
            </Panel>
          )}
          {visit.voice && (
            <Panel className="p-4 sm:p-5">
              <h2 className="display mb-3 text-lg">Voice note</h2>
              <VoiceNote {...visit.voice} />
            </Panel>
          )}
          {visit.photo && (
            <Panel className="p-4 sm:p-5">
              <h2 className="display mb-3 text-lg">Photo</h2>
              <PillBox caption={visit.photo} />
            </Panel>
          )}
          <Panel className="p-4 sm:p-5">
            <p className="text-sm">Something unclear, or something to check next time?</p>
            <a href={whatsAppHref(carerPhone(visit.carer))} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "mt-3 w-full")}>
              Ask {visit.carer.split(" ")[0]} on WhatsApp
            </a>
          </Panel>
        </div>
      </div>
    </>
  );
}
