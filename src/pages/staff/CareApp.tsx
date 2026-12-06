/*
  Care manager app: phone first, works offline, English and Bangla.
  Large targets and few words so a routine visit takes under 5 minutes (NFR-23).
*/
import { Camera, ClipboardList, Mic, Phone, Receipt, RefreshCw, Square, Sun, Wifi, WifiOff } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useNavigate, useOutletContext } from "react-router";
import { ItemStatus } from "../../components/care";
import { DemoPanel } from "../../components/DemoPanel";
import { SignOutButton } from "../../components/SignOutButton";
import { Button, ButtonLink, cx, Field, inputClass, Note, Panel, Segmented, Status, Switch } from "../../components/ui";
import { URGENT_ADVANCE_LIMIT } from "../../data/plans";
import { ELDERS, FAMILY, PEOPLE, TODAY } from "../../data/seed";
import { prepareFile, readReceipt, type ScannedReceipt } from "../../lib/readDocument";
import { asUpload, clock, MAX_SECONDS, useRecorder } from "../../lib/recorder";
import type { CareItem, FamilyWork } from "../../data/types";
import { atDhaka, dayLong, dayMonth, taka, time } from "../../lib/format";
import { useStore } from "../../state/store";
import { LangToggle, useLang } from "../../i18n/LangToggle";
import type { Lang } from "../../i18n/lang";
import { STRINGS, type Strings } from "./strings";

/** An ID made on the phone, so the server can tell a retry from a second record. */
const newId = () => crypto.randomUUID?.().slice(0, 13) ?? Date.now().toString(36);

type Duty = { sharing: boolean; busy: boolean; error: string; toggle: (on: boolean) => void };
type Ctx = { t: Strings; lang: Lang; duty: Duty };

/** How often the phone sends where it is while sharing. */
const SHARE_EVERY = 3 * 60_000;

/**
 * Sharing where the companion is, while on duty. It keeps going on every care page while the
 * app is open; the office sees the latest position only.
 */
function useDuty(t: Strings): Duty {
  const { state, account } = useStore();
  const sharing = state.sharingSince !== "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const locate = (then: (p: GeolocationPosition) => void, failed: () => void) => {
    if (!navigator.geolocation) {
      setError(t.locMissing);
      return failed();
    }
    navigator.geolocation.getCurrentPosition(then, () => (setError(t.locBlocked), failed()), { enableHighAccuracy: true, maximumAge: 60_000, timeout: 20_000 });
  };
  const send = (p: GeolocationPosition) => account("/location", { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });

  useEffect(() => {
    if (!sharing || !state.online) return;
    const timer = window.setInterval(
      () =>
        locate(
          (p) => void send(p),
          () => void account("/location/stop", {}),
        ),
      SHARE_EVERY,
    );
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharing, state.online]);

  const toggle = (on: boolean) => {
    setError("");
    if (!on) return void account("/location/stop", {});
    setBusy(true);
    locate(
      (p) => void send(p).then(() => setBusy(false)),
      () => setBusy(false),
    );
  };
  return { sharing, busy, error, toggle };
}
const useCare = () => useOutletContext<Ctx>();

export function CareLayout() {
  const { lang } = useLang();
  const { state, set, user, demo } = useStore();
  const t = STRINGS[lang];
  const duty = useDuty(t);
  // The signed-in care manager. The demo shortcut and sample data are built around Rumana.
  const who = (user?.name ?? PEOPLE.manager.name).split(" ");
  const queued = state.queue.filter((q) => !q.sent).length;
  const connection = "flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold";
  const online = (
    <>
      {state.online ? <Wifi aria-hidden className="size-4" /> : <WifiOff aria-hidden className="size-4" />}
      <span className="max-[420px]:sr-only">{state.online ? t.online : t.offline}</span>
    </>
  );
  const tabs = [
    { to: "/care", label: t.today, icon: Sun, end: true },
    { to: "/care/items", label: t.items, icon: ClipboardList },
    { to: "/care/expense", label: t.expense, icon: Receipt },
    { to: "/care/sync", label: t.sync, icon: RefreshCw, badge: queued },
  ];

  return (
    <div className="mx-auto min-h-dvh max-w-xl sm:border-x sm:border-line">
      <header className="sticky top-0 z-30 border-b border-line bg-cream/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <Link to="/care/profile" className="min-w-0 leading-tight" aria-label="Your profile">
            <span className="block truncate font-bold">
              {who[0]} <span className="max-sm:hidden">{who.slice(1).join(" ")}</span>
            </span>
            <span className="block truncate text-xs text-mauve">Shongeachi staff</span>
          </Link>
          <div className="flex items-center gap-2">
            {/* The phone's own connection. In demo mode it can be switched by hand, to try working offline. */}
            {demo ? (
              <button
                type="button"
                onClick={() => set({ online: !state.online })}
                aria-pressed={!state.online}
                title="Demo mode: tap to go offline or online"
                className={cx(connection, state.online ? "border border-plum/40 text-plum" : "bg-amber text-ink")}
              >
                {online}
              </button>
            ) : (
              <span role="status" className={cx(connection, state.online ? "border border-plum/40 text-plum" : "bg-amber text-ink")}>
                {online}
              </span>
            )}
            <LangToggle />
            <SignOutButton />
            <DemoPanel inHeader className="sm:hidden" />
          </div>
        </div>
      </header>

      {!state.online && <p className="bg-amber-tint px-4 py-2 text-sm font-semibold">{t.offlineNote}</p>}

      <main className="px-4 pt-4 pb-40">
        <Outlet context={{ t, lang, duty } satisfies Ctx} />
      </main>

      <nav aria-label="Care manager" className="fixed inset-x-0 bottom-0 z-30 mx-auto grid max-w-xl grid-cols-4 border-t border-line bg-cream">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cx(
                "relative flex min-h-15 flex-col items-center justify-center gap-0.5 text-xs font-semibold",
                isActive ? "bg-amber-tint text-ink" : "text-mauve",
              )
            }
          >
            <tab.icon aria-hidden className="size-5" />
            {tab.label}
            {tab.badge ? (
              <span className="tnum absolute top-1.5 left-1/2 ml-3 grid h-5 min-w-5 place-items-center rounded-full bg-amber px-1 text-2xs text-ink">
                {tab.badge}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>
      <DemoPanel raised className="max-sm:hidden" />
    </div>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <h1 tabIndex={-1} className="display mb-3 text-2xl">
      {children}
    </h1>
  );
}

function OnDuty() {
  const { t, duty } = useCare();
  const { state } = useStore();
  return (
    <Panel as="div" className={cx("mb-4 p-3", duty.sharing && "border-2 !border-leaf")}>
      <Switch label={t.shareLocation} hint={t.shareHint} checked={duty.sharing} onChange={(on) => !duty.busy && duty.toggle(on)} />
      {duty.sharing && state.sharingSince && (
        <p className="tnum text-xs text-mauve">{t.sharedAt.replace("{time}", time(atDhaka(state.sharingSince.slice(0, 10), state.sharingSince.slice(11))))}</p>
      )}
      {duty.error && (
        <p role="alert" className="mt-1 text-sm font-semibold text-rose">
          {duty.error}
        </p>
      )}
    </Panel>
  );
}

export function CareToday() {
  const { t } = useCare();
  const { state, selectFamily } = useStore();
  const recorded = state.queue.some((q) => !q.expense && q.send?.family === state.familyId);
  const openItems = state.items.filter((i) => !["verified", "refused"].includes(i.state)).length;
  const when = (stamp: string) => `${dayMonth(stamp.slice(0, 10))}, ${time(atDhaka(stamp.slice(0, 10), stamp.slice(11)))}`;
  return (
    <>
      <Heading>{t.visitsToday}</Heading>
      <p className="-mt-2 mb-3 text-sm text-mauve">{dayLong(TODAY)}</p>
      <OnDuty />

      {!state.families.length && <Note>{t.noFamilies}</Note>}

      <ul className="space-y-3">
        {state.families.map((f) => {
          const open = f.id === state.familyId;
          return (
            <li key={f.id}>
              <Panel className={cx("p-4", open && "border-2 !border-plum")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={cx("font-bold", open && "display text-xl")}>{f.name}</p>
                    <p className="text-sm text-mauve">{f.area}</p>
                  </div>
                  {f.companion && (
                    <span
                      className={cx(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        f.companion === "main" ? "bg-plum-tint text-plum" : "bg-sand-deep text-mauve",
                      )}
                    >
                      {f.companion === "main" ? t.mainCarer : t.backupCarer}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm">
                  {t.nextVisit}: {f.nextVisit ? when(f.nextVisit) : t.noVisit}
                </p>

                {open ? (
                  <>
                    <p className="mt-2 text-sm">
                      <span>{`${ELDERS.amma.name}, ${ELDERS.amma.age}`}</span>. <span>{`${ELDERS.abba.name}, ${ELDERS.abba.age}`}</span>. {t.openItems}:{" "}
                      <span className="tnum">{openItems}</span>.
                    </p>
                    {[...ELDERS.amma.instructions, ...ELDERS.abba.instructions].length > 0 && (
                      <>
                        <p className="mt-3 text-sm font-bold">{t.howThey}</p>
                        <ul className="list-disc pl-5 text-sm">
                          {[...ELDERS.amma.instructions, ...ELDERS.abba.instructions].map((i) => (
                            <li key={i}>{i}</li>
                          ))}
                        </ul>
                      </>
                    )}
                    {recorded ? (
                      <div className="mt-4 flex items-center justify-between gap-3">
                        <Status tone="ok">{t.done}</Status>
                        <ButtonLink to="/care/sync" variant="secondary">
                          {t.sync}
                        </ButtonLink>
                      </div>
                    ) : (
                      <ButtonLink to="/care/visit" size="lg" className="mt-4 w-full">
                        {t.startVisit}
                      </ButtonLink>
                    )}
                  </>
                ) : (
                  <Button variant="secondary" className="mt-3 w-full" onClick={() => void selectFamily(f.id)}>
                    {t.openFamily}
                  </Button>
                )}
              </Panel>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const AREAS = ["food", "medicine", "mobility", "mood", "safety", "money", "other"] as const;
type Area = (typeof AREAS)[number];
type Answer = "fine" | "watch" | "concern";

export function CareVisit() {
  const { t } = useCare();
  const { state, set, act, nowStamp, toast } = useStore();
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Partial<Record<Area, Answer>>>({});
  const [secret, setSecret] = useState<Partial<Record<Area, boolean>>>({});
  const [notes, setNotes] = useState<Partial<Record<Area, string>>>({});
  const [serious, setSerious] = useState(false);
  const [photoOk, setPhotoOk] = useState(false);
  const [photo, setPhoto] = useState("");
  const [voiceOk, setVoiceOk] = useState(false);
  const voice = useRecorder();
  const [minutes, setMinutes] = useState("60");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = Object.keys(answers).length;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (count < AREAS.length) {
      setError(true);
      document.getElementById(`area-${AREAS.find((a) => !answers[a])}`)?.scrollIntoView({ block: "center" });
      return;
    }
    // Offline records carry an ID made on the phone, so a retry never creates a duplicate.
    const id = newId();
    const label = `${t.visitLabel}, ${FAMILY.name}${Number(minutes) > 0 ? `, ${minutes} ${t.minShort}` : ""}${serious ? `, ${t.serious}` : ""}`;
    // A note marked private stays out of what is sent.
    const noted = AREAS.map((area) => [area, { answer: answers[area], note: secret[area] ? "" : (notes[area] ?? ""), private: secret[area] ?? false }]);
    voice.stop();
    const recorded = voiceOk && voice.result ? await asUpload(voice.result.blob) : undefined;
    // Base64 is a third larger than the file; the server keeps up to 3 MB.
    if (recorded && recorded.data.length > 4_000_000) return toast(t.voiceTooBig);
    const input = { clientId: id, savedAt: nowStamp, minutes: Number(minutes) || 0, serious, answers: Object.fromEntries(noted), voice: recorded };
    const online = state.online;
    setBusy(true);
    const sent = online && (await act("visit.save", input));
    setBusy(false);
    if (online && !sent) return;
    set((s) => ({
      queue: [
        { id, label, savedAt: nowStamp, sent, serious, send: sent ? undefined : { action: "visit.save", input, family: state.familyId ?? undefined } },
        ...s.queue,
      ],
    }));
    toast(state.online ? t.savedOnline : t.savedOffline);
    navigate("/care/sync");
  };

  return (
    <form onSubmit={save} noValidate>
      <Heading>{t.visitTitle}</Heading>
      <p className="tnum sticky top-16 z-20 -mx-4 mb-3 border-b border-line bg-sand/95 px-4 py-2 text-sm font-semibold" aria-live="polite">
        <span>{FAMILY.name}</span>: {count} / {AREAS.length} {t.answered}
      </p>

      <div className="space-y-3">
        {AREAS.map((area) => (
          <Panel key={area} as="div" id={`area-${area}`} className={cx("p-3", error && !answers[area] && "!border-rose")}>
            <fieldset>
              <legend className="mb-2 font-bold">{t[area]}</legend>
              <div className="grid grid-cols-3 gap-2">
                {(["fine", "watch", "concern"] as Answer[]).map((a) => (
                  <label
                    key={a}
                    className={cx(
                      "flex min-h-12 cursor-pointer items-center justify-center rounded-control border-2 px-1 text-center text-sm leading-tight font-semibold has-focus-visible:outline-3 has-focus-visible:outline-plum",
                      answers[area] === a
                        ? { fine: "border-leaf bg-leaf text-white", watch: "border-amber bg-amber text-ink", concern: "border-rose bg-rose text-white" }[a]
                        : "border-line bg-white",
                    )}
                  >
                    <input type="radio" name={area} className="sr-only" checked={answers[area] === a} onChange={() => setAnswers({ ...answers, [area]: a })} />
                    {t[a]}
                  </label>
                ))}
              </div>
            </fieldset>
            {answers[area] && answers[area] !== "fine" && (
              <input
                aria-label={`${t[area]}: ${t.note}`}
                placeholder={t.note}
                className={`${inputClass} mt-2`}
                value={notes[area] ?? ""}
                onChange={(e) => setNotes({ ...notes, [area]: e.target.value })}
              />
            )}
            <label className="mt-1 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-mauve">
              <input
                type="checkbox"
                className="size-4 accent-plum"
                checked={secret[area] ?? false}
                onChange={(e) => setSecret({ ...secret, [area]: e.target.checked })}
              />
              {t.keepPrivate}
            </label>
          </Panel>
        ))}

        <Panel as="div" className={cx("p-3", serious && "border-2 !border-rose")}>
          <Switch label={t.serious} hint={t.seriousHint} checked={serious} onChange={setSerious} />
          {serious && (
            <Note tone="late" className="mt-1">
              <p className="font-bold">{t.phoneDesk}</p>
              <Button className="mt-2 w-full" onClick={() => toast(`In the live app this calls ${PEOPLE.desk.phone}.`)}>
                <Phone aria-hidden className="size-4" /> {t.callDesk}
              </Button>
            </Note>
          )}
        </Panel>

        <Panel as="div" className="space-y-1 p-3">
          <p className="font-bold">{t.photo}</p>
          <Switch label={t.photoConsent} checked={photoOk} onChange={setPhotoOk} />
          <label
            className={cx(
              "flex min-h-11 items-center justify-center gap-2 rounded-control border border-plum/35 bg-white text-sm font-semibold text-plum has-focus-visible:outline-3 has-focus-visible:outline-plum",
              !photoOk && "pointer-events-none opacity-45",
            )}
          >
            <Camera aria-hidden className="size-4" /> {photo || t.addPhoto}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={!photoOk}
              className="sr-only"
              onChange={(e) => setPhoto(e.target.files?.[0]?.name ?? "")}
            />
          </label>
        </Panel>

        <Panel as="div" className="space-y-1 p-3">
          <p className="font-bold">{t.voice}</p>
          <Switch
            label={t.voiceConsent}
            checked={voiceOk}
            onChange={(v) => {
              setVoiceOk(v);
              if (!v) voice.clear();
            }}
          />
          <p className="text-xs text-mauve">{t.voiceHint}</p>
          {voice.result && !voice.recording ? (
            <div className="space-y-2">
              <audio controls src={voice.result.url} className="w-full" aria-label={t.voice} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" disabled={!voiceOk} onClick={() => void voice.start()}>
                  <Mic aria-hidden className="size-4" /> {t.voiceAgain}
                </Button>
                <Button variant="quiet" onClick={voice.clear}>
                  {t.voiceRemove}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant={voice.recording ? "danger" : "secondary"}
              className="w-full"
              disabled={!voiceOk}
              onClick={() => (voice.recording ? voice.stop() : void voice.start())}
            >
              {voice.recording ? <Square aria-hidden className="size-4" fill="currentColor" /> : <Mic aria-hidden className="size-4" />}
              {voice.recording ? t.stop : t.record}
              {voice.recording && <span className="tnum">{`${clock(voice.seconds)} / ${clock(MAX_SECONDS)}`}</span>}
            </Button>
          )}
          {voice.error && (
            <p role="alert" className="text-sm font-semibold text-rose">
              {voice.error === "blocked" ? t.micBlocked : t.micMissing}
            </p>
          )}
        </Panel>

        <Field label={t.minutes}>
          {(id) => (
            <input id={id} type="number" min="0" inputMode="numeric" className={inputClass} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          )}
        </Field>

        {error && count < AREAS.length && (
          <p role="alert" className="text-sm font-semibold text-rose">
            {t.answerAll}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {t.save}
        </Button>
      </div>
    </form>
  );
}

/** What the companion does next with one item. `family` is the item's family, which need not be the one open. */
function ItemWork({ item, family }: { item: CareItem; family: string }) {
  const { t } = useCare();
  const { act: actOpen, toast } = useStore();
  const act = (name: string, input: object) => actOpen(name, input, family);
  const [vendor, setVendor] = useState("");
  const [fee, setFee] = useState("0");
  const [proof, setProof] = useState("");
  const [needProof, setNeedProof] = useState(false);
  const total = item.vendorCost + item.fee;

  if (item.awaitingQuote) {
    return (
      <form
        className="mt-3 grid grid-cols-2 gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (vendor === "") return;
          void act("item.quote", { id: item.id, vendorCost: Math.max(0, Number(vendor)), fee: Math.max(0, Number(fee) || 0) }).then(
            (ok) => ok && toast(t.priceSent),
          );
        }}
      >
        <Field label={t.vendorPrice}>
          {(id) => (
            <input
              id={id}
              type="number"
              min="0"
              inputMode="numeric"
              required
              className={inputClass}
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
            />
          )}
        </Field>
        <Field label={t.ourFee}>
          {(id) => <input id={id} type="number" min="0" inputMode="numeric" className={inputClass} value={fee} onChange={(e) => setFee(e.target.value)} />}
        </Field>
        <Button type="submit" className="col-span-2" disabled={vendor === ""}>
          {t.sendPrice}
        </Button>
      </form>
    );
  }

  if (item.state === "proposed") return <p className="mt-2 text-sm text-mauve">{t.waitingFamily}</p>;
  if (item.state === "done") return <p className="mt-2 text-sm text-mauve">{t.waitingCheck}</p>;

  if (item.state === "approved" && total > 0) {
    return (
      <Button className="mt-3 w-full" onClick={() => void act("item.pay", { id: item.id })}>
        {t.markPaid}
      </Button>
    );
  }
  if (item.state === "approved" || item.state === "paid" || item.state === "overdue") {
    return (
      <Button className="mt-3 w-full" onClick={() => void act("item.book", { id: item.id })}>
        {t.markBooked}
      </Button>
    );
  }
  if (item.state === "arranged") {
    return (
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          // FR-15: no completion without evidence.
          if (!proof.trim()) return setNeedProof(true);
          void act("item.done", { id: item.id, proof: proof.trim() }).then((ok) => ok && toast(t.markedDone));
        }}
      >
        <Field label={t.proof}>{(id) => <input id={id} className={inputClass} value={proof} onChange={(e) => setProof(e.target.value)} />}</Field>
        {needProof && !proof.trim() && (
          <p role="alert" className="text-sm font-semibold text-rose">
            {t.proofNeeded}
          </p>
        )}
        <Button type="submit" className="w-full">
          {t.markDone}
        </Button>
      </form>
    );
  }
  return null;
}

const OPEN = (i: CareItem) => !["verified", "refused", "cancelled"].includes(i.state);

/**
 * Every family the companion serves, with its open care items: the server sends them for a
 * companion. Anyone else sees the open family alone.
 */
function useWork(): FamilyWork[] {
  const { state } = useStore();
  if (state.work.length) return state.work;
  const open = state.families.find((f) => f.id === state.familyId);
  if (!open) return [];
  return [
    {
      familyId: open.id,
      family: open.name,
      area: open.area,
      elders: { amma: ELDERS.amma.name, abba: ELDERS.abba.name },
      limits: state.limits,
      items: state.items.filter(OPEN),
    },
  ];
}

/** Which family: its name, where, and the parents, so nothing below it is mistaken for another family's. */
function FamilyTitle({ w }: { w: FamilyWork }) {
  const { t } = useCare();
  const { state } = useStore();
  return (
    <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 border-b-2 border-plum/25 pb-2">
      <div className="min-w-0">
        <h2 className="display text-xl">{w.family}</h2>
        <p className="text-sm text-mauve">
          <span>{`${w.elders.amma}, ${w.elders.abba}`}</span>
          {w.area && (
            <>
              . <span>{w.area}</span>
            </>
          )}
        </p>
      </div>
      {w.familyId === state.familyId && state.work.length > 1 && (
        <span className="rounded-full bg-plum-tint px-2.5 py-0.5 text-xs font-semibold text-plum">{t.openNow}</span>
      )}
    </div>
  );
}

export function CareItems() {
  const { t } = useCare();
  const work = useWork();
  return (
    <>
      <Heading>{t.items}</Heading>
      {!work.length && <Note>{t.noFamilies}</Note>}
      <div className="space-y-6">
        {work.map((w) => (
          <section key={w.familyId} aria-label={w.family}>
            <FamilyTitle w={w} />
            {!w.items.length && <p className="text-sm text-mauve">{t.nothingOpen}</p>}
            <ul className="space-y-3">
              {[...w.items]
                .sort((a, b) => a.due.localeCompare(b.due))
                .map((item) => (
                  <li key={item.id}>
                    <Panel as="div" className="p-4">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <ItemStatus item={item} />
                        <span className="text-xs text-mauve">{dayLong(item.due)}</span>
                      </div>
                      <p className="font-bold">{item.title}</p>
                      <p className="text-sm text-mauve">
                        {w.elders[item.elder]}
                        {item.vendorCost + item.fee > 0 && `, ${taka(item.vendorCost + item.fee)}`}
                      </p>
                      <ItemWork item={item} family={w.familyId} />
                    </Panel>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export function CareExpense() {
  const { t } = useCare();
  const { state, set, act, toast, nowStamp } = useStore();
  // Spending is for an item the family has agreed a price for. Choose the family first, then its item.
  const work = useWork().map((w) => ({ ...w, items: w.items.filter((i) => !i.awaitingQuote) }));
  const [familyId, setFamilyId] = useState(state.familyId ?? "");
  const [itemId, setItemId] = useState("");
  const chosen = work.find((w) => w.familyId === familyId) ?? work.find((w) => w.items.length) ?? work[0];
  const item = chosen?.items.find((i) => i.id === itemId) ?? chosen?.items[0];
  const [amount, setAmount] = useState("");
  const [receipt, setReceipt] = useState("");
  // The photo itself, kept with the expense.
  const [photo, setPhoto] = useState<{ mimeType: string; data: string } | null>(null);
  const [why, setWhy] = useState("");
  const [advance, setAdvance] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState("");
  const [scan, setScan] = useState<{ model: string; data: ScannedReceipt } | null>(null);
  // Counts photos, so a slow answer for an earlier one is ignored.
  const attempt = useRef(0);

  const clearScan = () => {
    attempt.current += 1;
    setReading(false);
    setReadError("");
    setScan(null);
  };

  /** The photo is attached either way. Reading it only saves typing: if it fails, type the amount. */
  const attach = async (file: File) => {
    clearScan();
    const mine = attempt.current;
    setReceipt(file.name);
    setPhoto(null);
    let prepared;
    try {
      prepared = await prepareFile(file);
    } catch (failure) {
      return setReadError((failure as Error).message);
    }
    if (mine !== attempt.current) return;
    setPhoto({ mimeType: prepared.mimeType, data: prepared.data });
    if (!state.online) return setReadError(t.readOffline);
    setReading(true);
    try {
      const answer = await readReceipt(prepared);
      if (mine !== attempt.current) return;
      const { data } = answer;
      if (data.documentType !== "receipt" || (!data.total && !data.lines.length)) {
        setReadError(t.notReceipt);
      } else {
        setScan(answer);
        if (data.total && data.currency === "BDT") setAmount(String(Math.round(data.total)));
      }
    } catch (failure) {
      if (mine === attempt.current) setReadError((failure as Error).message);
    }
    if (mine === attempt.current) setReading(false);
  };

  /** What the family sees as proof. The server adds a line for any gap from the amount paid. */
  const slip = () => {
    if (!scan || scan.data.currency !== "BDT") return undefined;
    const { vendor, number, date, lines } = scan.data;
    return { vendor, number, at: date, lines, readBy: scan.model };
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!chosen || !item || !(n > 0)) return setError(t.errItemAmount);
    if (!receipt && !why.trim()) return setError(t.errReceipt);
    if (reading) return setError(t.stillReading);
    // TC-10: above the limit, only the approved amount or a permitted urgent advance gets through.
    const approved = item.state === "proposed" ? 0 : item.vendorCost + item.fee;
    const limit = chosen.limits[item.elder];
    if (!advance && n > limit && n > approved) return setError(t.errLimit.replace("{amount}", taka(limit)));
    if (advance && n > URGENT_ADVANCE_LIMIT) return setError(t.errAdvance.replace("{amount}", taka(URGENT_ADVANCE_LIMIT)));

    const id = newId();
    const input = {
      clientId: id,
      itemId: item.id,
      amount: n,
      hasReceipt: Boolean(receipt),
      why: why.trim(),
      advance,
      receipt: slip(),
      photo: photo ?? undefined,
    };
    const online = state.online;
    if (online) {
      setBusy(true);
      const sent = await act("expense.add", input, chosen.familyId);
      setBusy(false);
      if (!sent) return;
    } else {
      set((s) => ({
        queue: [
          {
            id,
            label: `${t.expense}: ${chosen.family}, ${item.title}, ${taka(n)}`,
            savedAt: nowStamp,
            sent: false,
            expense: true,
            send: { action: "expense.add", input, family: chosen.familyId },
          },
          ...s.queue,
        ],
      }));
    }
    setAmount("");
    setReceipt("");
    setPhoto(null);
    clearScan();
    setWhy("");
    setAdvance(false);
    setError("");
    toast(online ? t.expenseSaved : t.expenseQueued);
  };

  return (
    <>
      <Heading>{t.expense}</Heading>
      <Panel as="div" className="p-4">
        <form onSubmit={submit} noValidate className="space-y-4">
          {work.length > 1 && (
            <Field label={t.forFamily}>
              {(id) => (
                <select
                  id={id}
                  className={inputClass}
                  value={chosen?.familyId ?? ""}
                  onChange={(e) => {
                    setFamilyId(e.target.value);
                    setItemId("");
                  }}
                >
                  {work.map((w) => (
                    <option key={w.familyId} value={w.familyId}>
                      {w.family}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          {chosen && <FamilyTitle w={chosen} />}
          {chosen && !chosen.items.length ? (
            <p className="text-sm text-mauve">{t.nothingToPay}</p>
          ) : (
            <Field label={t.forWhich}>
              {(id) => (
                <select id={id} className={inputClass} value={item?.id ?? ""} onChange={(e) => setItemId(e.target.value)}>
                  {chosen?.items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {`${i.title}, ${chosen.elders[i.elder]}`}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Field label={t.amount}>
            {(id) => (
              <input id={id} type="number" min="0" inputMode="numeric" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
            )}
          </Field>
          <label className="flex min-h-11 items-center justify-center gap-2 rounded-control border border-plum/35 text-sm font-semibold text-plum has-focus-visible:outline-3 has-focus-visible:outline-plum">
            <Camera aria-hidden className="size-4" /> <span className="max-w-56 truncate">{receipt || t.receipt}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void attach(file);
              }}
            />
          </label>
          <p className="!mt-1 text-xs text-mauve">{photo ? t.photoKept : t.sampleOnly}</p>
          <div aria-live="polite" className="empty:hidden">
            {reading && <p className="animate-pulse text-sm font-semibold">{t.reading}</p>}
            {readError && <Note tone="action">{readError}</Note>}
            {scan && (
              <div className="rounded-control border border-amber p-3 text-sm">
                <p className="font-bold">{t.readByCheck}</p>
                <p className="font-semibold">{scan.data.vendor || "?"}</p>
                <p className="text-xs text-mauve">
                  {[scan.data.number, scan.data.date && `${dayMonth(scan.data.date)} ${scan.data.date.slice(0, 4)}`].filter(Boolean).join(", ")}
                </p>
                <ul className="tnum mt-1">
                  {scan.data.lines.map((l, i) => (
                    <li key={`${l.label}-${i}`} className="flex justify-between gap-3">
                      <span>{l.label}</span>
                      <span>{l.amount}</span>
                    </li>
                  ))}
                </ul>
                <p className="tnum mt-1 flex justify-between gap-3 border-t border-line pt-1 font-bold">
                  <span>{t.total}</span>
                  <span>
                    {scan.data.currency} {scan.data.total || "?"}
                  </span>
                </p>
                {scan.data.currency !== "BDT" && <p className="mt-1 font-semibold text-rose">{t.notTaka}</p>}
                {scan.data.total > 0 && amount !== "" && Number(amount) !== Math.round(scan.data.total) && (
                  <p className="mt-1 font-semibold text-rose">{t.amountDiffers}</p>
                )}
                {(!scan.data.readable || scan.data.warnings.length > 0) && (
                  <ul className="mt-1 list-disc pl-5 text-amber-ink">
                    {!scan.data.readable && <li>The photo is hard to read.</li>}
                    {scan.data.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
          <Field label={t.noReceipt}>{(id) => <input id={id} className={inputClass} value={why} onChange={(e) => setWhy(e.target.value)} />}</Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-5 accent-plum" checked={advance} onChange={(e) => setAdvance(e.target.checked)} />
            {t.advance}
          </label>
          {error && (
            <p role="alert" className="text-sm font-semibold text-rose">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {t.saveExpense}
          </Button>
        </form>
      </Panel>
      <Note tone="late" className="mt-3 font-semibold">
        {t.never}
      </Note>
    </>
  );
}

export function CareSync() {
  const { t } = useCare();
  const { state, toast, sendQueue } = useStore();
  const [show, setShow] = useState<"all" | "waiting">("all");
  const waiting = state.queue.filter((q) => !q.sent);
  const rows = show === "all" ? state.queue : waiting;

  return (
    <>
      <Heading>{t.sync}</Heading>
      <Segmented
        label="Show"
        className="mb-3"
        value={show}
        onChange={setShow}
        options={[
          { value: "all", label: `${t.all}: ${state.queue.length}` },
          { value: "waiting", label: `${t.waiting}: ${waiting.length}` },
        ]}
      />
      <Panel as="div">
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-mauve">{t.nothingQueued}</p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 p-4">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{q.label}</span>
                  <span className="block text-xs text-mauve">
                    {time(atDhaka(TODAY, q.savedAt.slice(11)))}, ID {q.id}
                  </span>
                </span>
                <Status tone={q.sent ? "ok" : "wait"}>{q.sent ? t.sent : t.waiting}</Status>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {waiting.length > 0 && (
        <Button size="lg" className="mt-3 w-full" disabled={!state.online} onClick={() => void sendQueue().then((ok) => ok && toast(t.allSent))}>
          <RefreshCw aria-hidden className="size-4" /> {t.sendNow}
        </Button>
      )}
    </>
  );
}
