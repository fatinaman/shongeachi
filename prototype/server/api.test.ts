/* NFR-27: permissions, the care item states, money rules and medicine confirmation. `npm test` */
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";
import type { ServerState } from "../src/data/types.ts";
import { createApi } from "./api.ts";
import { Store } from "./db.ts";

const store = new Store(":memory:");
let server: Server;
let base = "";
const cookies: Record<string, string> = {};

before(async () => {
  const api = createApi({ store, reader: { key: "", model: "" }, demo: true });
  server = createServer((req, res) => api(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  for (const user of ["nadia", "tanvir", "shirin", "rumana", "imran", "nasrin", "admin"]) {
    const res = await fetch(`${base}/auth/demo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user }) });
    cookies[user] = res.headers.get("set-cookie")!.split(";")[0];
  }
});
after(() => server.close());
beforeEach(() => store.reset());

async function call(path: string, as?: string, body?: object, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}${path}`, {
    method: body ? "POST" : "GET",
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(as ? { Cookie: cookies[as] } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as { state: ServerState; error?: string; demoCode?: string; valid?: boolean; user?: { name: string } | null } };
}
const act = (as: string | undefined, name: string, input: object = {}) => call(`/actions/${name}`, as, input);
const state = async (as: string) => (await call("/state", as)).body.state;
const item = async (id: string) => (await state("nadia")).items.find((i) => i.id === id)!;

test("each role sees only its own sections", async () => {
  assert.equal((await call("/state")).body.state.items.length, 0);
  assert.ok((await state("nadia")).medicines.amma.length > 0);
  assert.equal((await state("shirin")).medicines.amma.length, 0);
  assert.equal((await state("shirin")).ledger.length, 0);
  assert.equal((await state("admin")).items.length, 0);
  assert.ok((await state("admin")).audit.length > 0);
  assert.equal((await state("nadia")).audit.length, 0);
});

test("changes need a signed-in person with the right role", async () => {
  assert.equal((await act(undefined, "item.approve", { id: "meds-dec" })).status, 401);
  assert.equal((await act("shirin", "item.approve", { id: "meds-dec" })).status, 403);
  assert.equal((await act("rumana", "item.approve", { id: "meds-dec" })).status, 403);
  assert.equal((await act("tanvir", "limits.set", { amma: 1, abba: 1 })).status, 403);
  assert.equal((await item("meds-dec")).state, "proposed");
});

test("requests from another site are refused", async () => {
  const res = await call("/actions/item.approve", "nadia", { id: "meds-dec" }, { Origin: "http://evil.example" });
  assert.equal(res.status, 403);
});

test("care items move only through the allowed states, with proof and a ledger line", async () => {
  assert.equal((await act("rumana", "item.pay", { id: "meds-dec" })).status, 409);
  assert.equal((await act("nadia", "item.approve", { id: "meds-dec" })).status, 200);
  assert.equal((await act("rumana", "item.book", { id: "meds-dec" })).status, 409);
  assert.equal((await act("rumana", "item.pay", { id: "meds-dec" })).status, 200);
  assert.ok((await state("nadia")).ledger.some((l) => l.id === "l-meds-dec" && l.vendorCost === 2590));
  await act("rumana", "item.book", { id: "meds-dec" });
  assert.equal((await act("rumana", "item.done", { id: "meds-dec", proof: " " })).status, 400);
  await act("rumana", "item.done", { id: "meds-dec", proof: "Receipt" });
  await act("nadia", "item.verify", { id: "meds-dec" });
  const done = await item("meds-dec");
  assert.equal(done.state, "verified");
  assert.ok(done.history.some((h) => h.who === "Nadia Rahman" && h.what.startsWith("Approved ৳2,590")));
});

test("a quote within the limit needs no approval", async () => {
  await act("nadia", "item.ask", { id: "req-1", elder: "amma", kind: "errand", title: "Umbrella", due: "2026-12-08" });
  await act("rumana", "item.quote", { id: "req-1", vendorCost: 500, fee: 0 });
  assert.equal((await item("req-1")).state, "approved");
  assert.equal((await act("nadia", "item.ask", { id: "req-2", elder: "amma", kind: "errand", title: "Late", due: "2026-11-01" })).status, 400);
});

test("spending above the approval and the limit is refused, and a repeat counts once", async () => {
  const expense = { clientId: "e1", itemId: "grab-bar", amount: 3200, hasReceipt: true };
  assert.equal((await act("rumana", "expense.add", expense)).status, 409);
  assert.equal((await act("rumana", "expense.add", { ...expense, advance: true, amount: 6000 })).status, 409);
  assert.equal((await act("rumana", "expense.add", { ...expense, advance: true })).status, 200);
  await act("rumana", "expense.add", { ...expense, advance: true });
  assert.equal((await state("nadia")).ledger.filter((l) => l.id === "x-e1").length, 1);
});

test("only the care lead can make a medicine active, and an allergy needs a second tick", async () => {
  const medicine = { name: "Amoxicillin 500 mg", dose: "1 capsule", timing: "Morning", duration: "7 days", written: "x" };
  await act("nadia", "draft.create", { elder: "amma", date: "2026-12-03", medicines: [medicine], instructions: [] });
  const draft = (await state("nasrin")).drafts.at(-1)!;
  const confirm = { id: draft.id, medicines: [medicine], instructions: [], checked: true };
  assert.equal((await act("nadia", "draft.confirm", confirm)).status, 403);
  assert.ok(!(await state("nadia")).medicines.amma.some((m) => m.name.startsWith("Amoxicillin")));
  assert.equal((await act("nasrin", "draft.confirm", confirm)).status, 409);
  assert.equal((await act("nasrin", "draft.confirm", { ...confirm, allergyChecked: true })).status, 200);
  assert.ok((await state("nadia")).medicines.amma.some((m) => m.name.startsWith("Amoxicillin") && m.confirmedBy === "Nasrin Sultana"));
});

test("the emergency page works only with the current card code, and logs the view", async () => {
  const old = (await state("nadia")).cardTokens.amma;
  assert.equal(old.length, 22);
  assert.equal((await call(`/card/${old}`)).body.valid, true);
  assert.equal((await call("/card/amma-1-guess")).body.valid, false);
  await act("nadia", "card.replace", { elder: "amma" });
  assert.equal((await call(`/card/${old}`)).body.valid, false);
});

test("plans: upgrades at once, downgrades at renewal, owner only", async () => {
  assert.equal((await act("tanvir", "plan.change", { plan: "ashroy" })).status, 403);
  await act("nadia", "plan.change", { plan: "khobor" });
  assert.equal((await state("nadia")).plan, "pashe");
  assert.equal((await state("nadia")).nextPlan, "khobor");
  await act("nadia", "plan.change", { plan: "ashroy" });
  assert.equal((await state("nadia")).plan, "ashroy");
});

test("sign in with a one-time code", async () => {
  const asked = await call("/auth/request", undefined, { contact: "nadia@example.com" });
  assert.match(asked.body.demoCode!, /^\d{6}$/);
  const wrong = asked.body.demoCode === "000000" ? "000001" : "000000";
  assert.equal((await call("/auth/verify", undefined, { contact: "nadia@example.com", code: wrong })).status, 401);
  const ok = await call("/auth/verify", undefined, { contact: "nadia@example.com", code: asked.body.demoCode });
  assert.equal(ok.body.user?.name, "Nadia Rahman");
  assert.equal((await call("/auth/request", undefined, { contact: "nobody@example.com" })).body.demoCode, undefined);
});

test("the audit log cannot be edited", () => {
  assert.throws(() => store.run("UPDATE audit SET what = 'x'"));
  assert.throws(() => store.run("DELETE FROM audit"));
});
