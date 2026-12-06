/*
  What the screens know. The server owns the data and the rules (server/actions.ts); this
  keeps a copy of what the signed-in person may see, and asks the server for every change.
  Only three things live in the browser: your city, and the care manager's offline switch
  and queue of records waiting to be sent.
*/
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Role } from "../data/rules";
import { applyProfile, setToday, TODAY } from "../data/seed";
import type { CheckState, ElderId, Medicine, QueuedRecord, ServerState } from "../data/types";
import { atDhaka, CITIES, type CityId } from "../lib/format";

export { needsApproval, overdueItems } from "../data/rules";

/** "Dhanmondi, Dhaka": where the open family's parents live. */
export const familyPlace = (s: ServerState) => [s.families.find((f) => f.id === s.familyId)?.area, "Dhaka"].filter(Boolean).join(", ");

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
}

interface Local {
  /** Unset until the person chooses: then the city the family's owner lives in. */
  city?: CityId;
  online: boolean;
  queue: QueuedRecord[];
}

export type State = ServerState & Omit<Local, "city"> & { city: CityId };

const LOCAL_KEY = "shongeachi-local-v1";
const freshLocal: Local = { online: true, queue: [] };

const empty: ServerState = {
  account: null,
  check: "received",
  items: [],
  ledger: [],
  limits: { amma: 0, abba: 0 },
  questions: { amma: [], abba: [] },
  drafts: [],
  medicines: { amma: [], abba: [] },
  documents: [],
  cardVersion: { amma: 1, abba: 1 },
  cardTokens: { amma: "", abba: "" },
  cardViews: { amma: [], abba: [] },
  deadline: "09:00",
  grace: 30,
  activeDays: [true, true, true, true, true, true, true],
  pauses: [],
  plan: "pashe",
  nextPlan: null,
  cycle: "monthly",
  pausedFrom: null,
  cancelled: false,
  complaints: [],
  channels: { whatsapp: true, sms: true, email: false },
  invited: [],
  records: [],
  deskResults: {},
  deskClosed: {},
  audit: [],
  leads: [],
  members: [],
  familyId: null,
  families: [],
  profile: null,
  allFamilies: [],
  carers: [],
  applications: [],
  bookings: [],
  media: [],
  allMedia: [],
  allLedger: [],
  positions: [],
  sharingSince: "",
  me: null,
  requests: [],
  reports: [],
  reportsToCheck: [],
  work: [],
  parentCode: "",
};

function loadLocal(): Local {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    // Whether the device is online is never remembered: it is read from the browser.
    if (raw) return { ...freshLocal, ...(JSON.parse(raw) as Partial<Local>), online: navigator.onLine };
  } catch {
    /* Blocked storage: the app works, it just forgets these on refresh. */
  }
  return { ...freshLocal, online: navigator.onLine };
}

const NO_SERVER = "Can't reach Shongeachi. Check your connection and try again.";

/** One call to the API. Throws an Error with a message fit to show. */
export async function api<T>(path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new Error(NO_SERVER);
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? NO_SERVER);
  return data;
}

interface Answer {
  state: ServerState;
  user?: User | null;
  now?: string;
  demo?: boolean;
}

interface Store {
  state: State;
  user: User | null;
  /** False until the server has first answered. */
  ready: boolean;
  /** Set when the server cannot be reached. */
  broken: string;
  demo: boolean;
  now: Date;
  nowStamp: string;
  /** Changes the things kept in this browser. */
  set: (change: Partial<Local> | ((s: State) => Partial<Local>)) => void;
  /**
   * Asks the server to make a change, to the open family or to `family` (another family this
   * person may open, which stays closed). False (with the reason shown) if it refuses.
   */
  act: (name: string, input?: object, family?: string) => Promise<boolean>;
  refresh: () => Promise<void>;
  signInDemo: (userId: string) => Promise<boolean>;
  /**
   * One step of signing in (/auth/password, /auth/verify, /auth/link/verify). Answers the account
   * once signed in, or `second` when a code was emailed and is needed next. Throws the reason if refused.
   */
  signInWith: (path: string, body: object) => Promise<{ user?: User; second?: boolean; demoCode?: string }>;
  /** Changes your own account (/account/update, /account/password) or shares where you are (/location). False, with the reason shown, if refused. */
  account: (path: "/account/update" | "/account/password" | "/location" | "/location/stop", body: object) => Promise<boolean>;
  signOut: () => Promise<void>;
  setCheck: (check: CheckState) => Promise<void>;
  /** Opens another family this person works with or belongs to. */
  selectFamily: (id: string) => Promise<boolean>;
  reset: () => Promise<void>;
  /** Sends everything the care manager saved while offline. */
  sendQueue: () => Promise<boolean>;
  toast: (message: string) => void;
  message: string;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [server, setServer] = useState<ServerState>(empty);
  const [local, setLocal] = useState<Local>(loadLocal);
  const [user, setUser] = useState<User | null>(null);
  const [nowStamp, setNowStamp] = useState(`${TODAY}T09:14`);
  const [demo, setDemo] = useState(false);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState("");
  const [message, setMessage] = useState("");
  // Counts answers asked for, so a slow older one never overwrites a newer one.
  const asked = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(local));
    } catch {
      /* see loadLocal() */
    }
  }, [local]);

  // Follows the phone's connection, so records are kept on the phone while there is none.
  useEffect(() => {
    const changed = () => setLocal((l) => ({ ...l, online: navigator.onLine }));
    window.addEventListener("online", changed);
    window.addEventListener("offline", changed);
    return () => {
      window.removeEventListener("online", changed);
      window.removeEventListener("offline", changed);
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4500);
    return () => window.clearTimeout(timer);
  }, [message]);

  const take = useCallback((answer: Answer) => {
    // The open family's names, parents and contacts, read by the screens through data/seed.
    applyProfile(answer.state.profile);
    setServer(answer.state);
    if (answer.user !== undefined) setUser(answer.user);
    if (answer.now) {
      setToday(answer.now.slice(0, 10));
      setNowStamp(answer.now);
    }
    if (answer.demo !== undefined) setDemo(answer.demo);
    setBroken("");
    setReady(true);
  }, []);

  const request = useCallback(
    async (path: string, body?: object) => {
      const mine = ++asked.current;
      const answer = await api<Answer>(path, body);
      if (mine === asked.current) take(answer);
      return answer;
    },
    [take],
  );

  const refresh = useCallback(async () => {
    try {
      await request("/state");
    } catch (error) {
      setBroken((error as Error).message);
      setReady(true);
    }
  }, [request]);

  // Other people change things too: look again when you come back, and every 15 seconds.
  useEffect(() => {
    void refresh();
    const again = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(again, 15_000);
    window.addEventListener("focus", again);
    window.addEventListener("hashchange", again);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", again);
      window.removeEventListener("hashchange", again);
    };
  }, [refresh]);

  const attempt = useCallback(
    async (path: string, body: object) => {
      try {
        await request(path, body);
        return true;
      } catch (error) {
        setMessage((error as Error).message);
        void refresh();
        return false;
      }
    },
    [request, refresh],
  );

  const act = useCallback<Store["act"]>(
    (name, input = {}, family) => attempt(`/actions/${name}${family ? `?family=${encodeURIComponent(family)}` : ""}`, input),
    [attempt],
  );

  const set = useCallback<Store["set"]>(
    (change) => {
      setLocal((l) => ({ ...l, ...(typeof change === "function" ? change({ ...server, ...l, city: l.city ?? "toronto" }) : change) }));
    },
    [server],
  );

  const signInDemo = useCallback<Store["signInDemo"]>((userId) => attempt("/auth/demo", { user: userId }), [attempt]);

  const signInWith = useCallback<Store["signInWith"]>(
    async (path, body) => {
      const answer = await api<Partial<Answer> & { second?: boolean; demoCode?: string }>(path, body);
      if (answer.state) take(answer as Answer);
      return { user: answer.user ?? undefined, second: answer.second, demoCode: answer.demoCode };
    },
    [take],
  );

  const account = useCallback<Store["account"]>((path, body) => attempt(path, body), [attempt]);

  const signOut = useCallback(async () => {
    // A sign-out link also changes the page, which asks for /state at the same moment. If that answer
    // comes back after the sign-out it still says "signed in". So once signed out, every answer to a
    // request sent before is ignored, and the signed-out answer is the one kept.
    try {
      const answer = await api<Answer>("/auth/logout", {});
      asked.current += 1;
      take(answer);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }, [take]);

  const setCheck = useCallback<Store["setCheck"]>(
    async (check) => {
      await attempt("/demo/check", { check });
    },
    [attempt],
  );

  const selectFamily = useCallback<Store["selectFamily"]>((id) => attempt("/family/select", { id }), [attempt]);

  const reset = useCallback(async () => {
    if (!(await attempt("/demo/reset", {}))) return;
    setLocal(freshLocal);
    setMessage("Demo reset to the starting data.");
  }, [attempt]);

  const sendQueue = useCallback(async () => {
    // One at a time and in order. A record already received is ignored by the server, so retrying is safe.
    // Each record goes to the family it was saved for; the family open on screen stays open.
    for (const record of [...local.queue].reverse()) {
      if (record.sent || !record.send) continue;
      if (!(await act(record.send.action, record.send.input, record.send.family))) return false;
      setLocal((l) => ({ ...l, queue: l.queue.map((q) => (q.id === record.id ? { ...q, sent: true, send: undefined } : q)) }));
    }
    return true;
  }, [local.queue, act]);

  const state = useMemo<State>(() => {
    const home = CITIES.find((c) => c.label === server.profile?.family.city)?.id ?? "toronto";
    return { ...server, ...local, city: local.city ?? home };
  }, [server, local]);
  const now = useMemo(() => atDhaka(nowStamp.slice(0, 10), nowStamp.slice(11)), [nowStamp]);

  const value: Store = {
    state,
    user,
    ready,
    broken,
    demo,
    now,
    nowStamp,
    set,
    act,
    refresh,
    signInDemo,
    signInWith,
    account,
    signOut,
    setCheck,
    selectFamily,
    reset,
    sendQueue,
    toast: setMessage,
    message,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}

/** The active list: only medicines a named person has confirmed (FR-47). */
export function useMedicines(elder: ElderId): Medicine[] {
  return useStore().state.medicines[elder];
}
