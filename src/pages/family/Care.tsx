import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { History, ItemRow, ItemStatus, Quote, ReceiptSlip, StateTrack } from "../../components/care";
import { Button, ButtonLink, buttonClass, cx, Dialog, Empty, Field, inputClass, Note, PageHeader, Panel, PanelHeader, Segmented } from "../../components/ui";
import { ELDERS, PEOPLE, TODAY } from "../../data/seed";
import type { CareItem, ElderId, ItemKind } from "../../data/types";
import { dayLong, taka } from "../../lib/format";
import { useStore } from "../../state/store";
import { whatsAppHref } from "../../components/Tel";

type Filter = "you" | "moving" | "finished";

const inFilter: Record<Filter, (i: CareItem) => boolean> = {
  you: (i) => (i.state === "proposed" && !i.awaitingQuote) || i.state === "overdue" || i.state === "done",
  moving: (i) => Boolean(i.awaitingQuote) || ["approved", "paid", "arranged"].includes(i.state),
  finished: (i) => ["verified", "refused", "cancelled"].includes(i.state),
};

function AskForHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { act, toast } = useStore();
  const navigate = useNavigate();
  const [elder, setElder] = useState<ElderId>("amma");
  const [kind, setKind] = useState<ItemKind>("medicine");
  const [what, setWhat] = useState("");
  const [due, setDue] = useState("2026-12-11");
  const [error, setError] = useState("");
  const [dueError, setDueError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const noWhat = what.trim().length < 5 ? "Tell us what you need, in a few words at least." : "";
    const noDue = !due || due < TODAY ? "Choose a date, today or later." : "";
    setError(noWhat);
    setDueError(noDue);
    if (noWhat || noDue) return;
    const title = what.trim().split(/[.\n]/)[0].slice(0, 60);
    const id = `req-${Date.now().toString(36)}`;
    if (!(await act("item.ask", { id, elder, kind, title, detail: what.trim(), due }))) return;
    setWhat("");
    onClose();
    toast("Sent. We reply with a price within 2 hours, 8 am to 10 pm Dhaka time.");
    navigate(`/family/care/${id}`);
  };

  return (
    <Dialog open={open} onClose={onClose} title="Ask for help">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <p className="mb-1 text-sm font-semibold">Who is it for?</p>
          <Segmented
            label="Who is it for"
            value={elder}
            onChange={setElder}
            options={[
              { value: "amma", label: "Amma" },
              { value: "abba", label: "Abba" },
            ]}
          />
        </div>
        <Field label="Kind of help">
          {(id) => (
            <select id={id} className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}>
              <option value="medicine">Medicine</option>
              <option value="appointment">Doctor visit and transport</option>
              <option value="repair">Plumber or electrician</option>
              <option value="errand">Groceries or an errand</option>
              <option value="home">Something to check at home</option>
            </select>
          )}
        </Field>
        <Field label="What do you need?" hint="For example: is the geyser working? Abba's reading glasses are broken.">
          {(id, hint) => (
            <>
              <textarea
                id={id}
                aria-describedby={hint}
                aria-invalid={error ? true : undefined}
                rows={3}
                className={`${inputClass} py-2`}
                value={what}
                onChange={(e) => setWhat(e.target.value)}
              />
              {error && (
                <p role="alert" className="mt-1 text-sm font-semibold text-rose">
                  {error}
                </p>
              )}
            </>
          )}
        </Field>
        <Field label="By when?">
          {(id) => (
            <>
              <input
                id={id}
                type="date"
                className={inputClass}
                min={TODAY}
                aria-invalid={dueError ? true : undefined}
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
              {dueError && (
                <p role="alert" className="mt-1 text-sm font-semibold text-rose">
                  {dueError}
                </p>
              )}
            </>
          )}
        </Field>
        <p className="text-sm text-mauve">Nothing is bought until you have seen the price. For anything urgent, use the urgent line instead.</p>
        <Button type="submit" size="lg" className="w-full">
          Send request
        </Button>
      </form>
    </Dialog>
  );
}

export function CareList() {
  const { state } = useStore();
  const [filter, setFilter] = useState<Filter>("you");
  const [asking, setAsking] = useState(false);
  const rows = state.items.filter(inFilter[filter]).sort((a, b) => a.due.localeCompare(b.due));
  const count = (f: Filter) => state.items.filter(inFilter[f]).length;

  return (
    <>
      <PageHeader
        title="Care items"
        actions={
          <Button onClick={() => setAsking(true)}>
            <Plus aria-hidden className="size-4" /> Ask for help
          </Button>
        }
      >
        Every instruction and request, with one owner and a due date, until there is proof it was done.
      </PageHeader>

      <Segmented
        label="Show"
        className="mb-4"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "you", label: `Needs you (${count("you")})` },
          { value: "moving", label: `Under way (${count("moving")})` },
          { value: "finished", label: `Closed (${count("finished")})` },
        ]}
      />

      <Panel>
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map((i) => (
              <ItemRow key={i.id} item={i} to={`/family/care/${i.id}`} />
            ))}
          </ul>
        ) : (
          <Empty title={filter === "you" ? "Nothing needs you right now" : "Nothing here yet"}>
            {filter === "you" ? "We message you when something needs a decision." : "Items appear here as they move along."}
          </Empty>
        )}
      </Panel>
      <AskForHelp open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

export function CareDetail() {
  const { id } = useParams();
  const { state, act, toast, user } = useStore();
  const [confirm, setConfirm] = useState<"approve" | "decline" | null>(null);
  const [reason, setReason] = useState("");
  const item = state.items.find((i) => i.id === id);

  if (!item) {
    return (
      <>
        <PageHeader title="We can't find that item" back={{ to: "/family/care", label: "All care items" }} />
        <p>It may have been removed when the demo was reset.</p>
      </>
    );
  }

  const total = item.vendorCost + item.fee;
  const open = item.state === "proposed" && !item.awaitingQuote;
  const owner = item.owner.split(" ")[0];
  const elder = ELDERS[item.elder].call;
  const approval = [...item.history].reverse().find((h) => /^(Approved(?!\.)|Approved\.|Declined)/.test(h.what));

  const approve = async () => {
    setConfirm(null);
    if (await act("item.approve", { id: item.id })) toast(`Approved. ${owner} has been told.`);
  };
  const decline = async () => {
    setConfirm(null);
    if (await act("item.decline", { id: item.id, reason })) toast(`Declined. Nothing will be bought. ${owner} has been told.`);
  };

  return (
    <>
      <PageHeader title={item.title} back={{ to: "/family/care", label: "All care items" }}>
        For {elder}. {owner} has it. Due {dayLong(item.due)}.{item.repeats && ` Repeats ${item.repeats.toLowerCase()}.`}
      </PageHeader>

      {/* Phones read in decision order: what it is, the price, then progress and history. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-6">
        <div className="contents lg:block lg:min-w-0 lg:space-y-4">
          <Panel className="order-1 p-4 sm:p-6">
            <ItemStatus item={item} />
            {item.detail !== item.title && <p className="mt-3 max-w-[62ch]">{item.detail}</p>}
            {item.elderNote && (
              <div className="mt-3 border-l-3 border-amber pl-3">
                <p className="text-xs font-semibold text-mauve">{elder}'s wishes</p>
                <p className="max-w-[60ch] font-voice text-base leading-relaxed">{item.elderNote}</p>
              </div>
            )}
            <p className="mt-3 text-xs text-mauve">From: {item.source}</p>
          </Panel>

          <Panel className="order-3 p-4 sm:p-6">
            <h2 className="display mb-3 text-lg">Progress</h2>
            <StateTrack item={item} />
          </Panel>

          {(item.receipt || item.proof) && (
            <Panel className="order-3 p-4 sm:p-6">
              <h2 className="display text-lg">Proof</h2>
              {item.proof && <p className="mt-1 text-sm">{item.proof}</p>}
              {item.receipt && (
                <div className="mt-3 max-w-sm">
                  <ReceiptSlip receipt={item.receipt} />
                </div>
              )}
              {item.state === "done" && (
                <Button
                  className="mt-4"
                  onClick={async () => {
                    if (await act("item.verify", { id: item.id })) toast("Marked as checked. Thank you.");
                  }}
                >
                  Confirm it was done
                </Button>
              )}
            </Panel>
          )}
        </div>

        <div className="contents lg:block lg:space-y-4">
          {item.awaitingQuote ? (
            <Note className="order-2">
              We are getting a price. You will see the vendor's price and our fee separately, and {elder} is told, before anything is bought.
            </Note>
          ) : (
            <Panel className={cx("order-2 p-4 sm:p-5", open && "!border-amber !bg-amber-tint")}>
              <h2 className="display mb-1 text-lg">{open ? "Price to approve" : "Price"}</h2>
              <Quote item={item} />
              {open && (
                <>
                  <p className="mt-3 text-xs text-mauve">
                    {total > state.limits[item.elder]
                      ? `Above your ${taka(state.limits[item.elder])} limit for ${elder}, so we wait for you.`
                      : "Quoted before you raised your limit, so we still wait for your yes."}{" "}
                    Vendor bills are charged at cost.
                  </p>
                  <div className="mt-3 grid gap-2">
                    <Button size="lg" onClick={() => setConfirm("approve")}>
                      Approve {taka(total)}
                    </Button>
                    <Button variant="danger" onClick={() => setConfirm("decline")}>
                      Decline
                    </Button>
                  </div>
                </>
              )}
              {approval && (
                <Note className="mt-3">
                  {approval.who === user?.name
                    ? approval.what.startsWith("Approved")
                      ? "You approved this"
                      : "You declined this"
                    : `${approval.who} ${approval.what.startsWith("Approved") ? "approved this" : "declined this"}`}
                  . Recorded with name and time, and it can't be edited.
                </Note>
              )}
            </Panel>
          )}

          {item.state === "overdue" && (
            <Panel className="order-2 p-4 sm:p-5">
              <p className="text-sm">{owner} owns this. The latest note is in the history below.</p>
              <a href={whatsAppHref(PEOPLE.manager.phone)} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md", "mt-3 w-full")}>
                Ask {owner} about it on WhatsApp
              </a>
            </Panel>
          )}

          <Panel className="order-4">
            <PanelHeader title="History" />
            <div className="px-4 pb-4 sm:px-6">
              <History item={item} />
            </div>
          </Panel>
          <ButtonLink to="/family/money" variant="quiet" className="order-5 self-start">
            See all spending
          </ButtonLink>
        </div>
      </div>

      <Dialog open={confirm === "approve"} onClose={() => setConfirm(null)} title={`Approve ${taka(total)}?`}>
        <p className="text-sm">
          {item.title}. {owner} goes ahead once you approve.
        </p>
        <div className="mt-3">
          <Quote item={item} />
        </div>
        <p className="mt-3 text-sm text-mauve">Your approval is recorded with your name and the time. It can't be edited afterwards.</p>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Not yet
          </Button>
          <Button onClick={approve}>Approve {taka(total)}</Button>
        </div>
      </Dialog>

      <Dialog open={confirm === "decline"} onClose={() => setConfirm(null)} title="Decline this?">
        <p className="text-sm">Nothing will be bought or charged. {owner} will be told, and can propose something else.</p>
        <Field label="Reason (optional)" className="mt-3">
          {(fid) => <textarea id={fid} rows={2} className={`${inputClass} py-2`} value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Keep it
          </Button>
          <Button variant="danger" onClick={decline}>
            Decline
          </Button>
        </div>
      </Dialog>
    </>
  );
}
