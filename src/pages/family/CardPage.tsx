import { ExternalLink, Printer, RefreshCw } from "lucide-react";
import { useState } from "react";
import { EmergencyCard } from "../../components/EmergencyCard";
import { Button, ButtonLink, Dialog, PageHeader, Panel, PanelHeader, Segmented } from "../../components/ui";
import { ELDERS, EMERGENCY, PEOPLE } from "../../data/seed";
import type { ElderId } from "../../data/types";
import { dayMonth, stamp } from "../../lib/format";
import { useStore } from "../../state/store";

export function CardPage() {
  const { state, act, toast } = useStore();
  const [elder, setElder] = useState<ElderId>("amma");
  const [confirm, setConfirm] = useState(false);
  const version = state.cardVersion[elder];
  const call = ELDERS[elder].call;

  const replace = async () => {
    setConfirm(false);
    if (await act("card.replace", { elder })) toast("Old code switched off. Rumana brings the new card on the next visit.");
  };

  return (
    <>
      <PageHeader title="Emergency card">By the door and in the wallet. A neighbour or doctor can read it with no app and no signal.</PageHeader>

      <Segmented
        label="Whose card"
        className="no-print mb-4"
        value={elder}
        onChange={setElder}
        options={[
          { value: "amma", label: "Amma's card" },
          { value: "abba", label: "Abba's card" },
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
        <div className="min-w-0">
          <EmergencyCard elder={elder} version={version} />
          <div className="no-print mx-auto mt-3 flex max-w-md flex-wrap gap-2">
            <Button onClick={() => window.print()} className="flex-1">
              <Printer aria-hidden className="size-4" /> Print card
            </Button>
            <ButtonLink to={`/e/${state.cardTokens[elder]}`} variant="secondary" className="flex-1">
              <ExternalLink aria-hidden className="size-4" /> See the scanned page
            </ButtonLink>
          </div>
        </div>

        <div className="no-print space-y-4">
          <Panel className="p-4 sm:p-5">
            {EMERGENCY.confirmed && EMERGENCY.reviewBy ? (
              <p className="text-sm">
                Facts last confirmed <strong>{`${dayMonth(EMERGENCY.confirmed)} ${EMERGENCY.confirmed.slice(0, 4)}`}</strong>. We check them again by{" "}
                {`${dayMonth(EMERGENCY.reviewBy)} ${EMERGENCY.reviewBy.slice(0, 4)}`}, and after any change of medicine.
              </p>
            ) : (
              <p className="text-sm">
                Your care manager confirms these facts with you and your parents at the first visit. Until then the card shows only what you gave us.
              </p>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Who opened the page" />
            <ul className="divide-y divide-line border-y border-line">
              {state.cardViews[elder].map((v) => (
                <li key={v.at + v.where} className="px-4 py-2 text-sm sm:px-5">
                  <span className="block font-semibold">{stamp(v.at)}</span>
                  <span className="text-xs text-mauve">{v.where}</span>
                </li>
              ))}
              {state.cardViews[elder].length === 0 && <li className="px-5 py-3 text-sm text-mauve">Nobody has opened this card.</li>}
            </ul>
            <div className="p-4 sm:px-5">
              <p className="mb-2 text-xs text-mauve">We message you every time. If a card is lost, switch it off.</p>
              <Button variant="danger" className="w-full" onClick={() => setConfirm(true)}>
                <RefreshCw aria-hidden className="size-4" /> Replace this card
              </Button>
            </div>
          </Panel>
        </div>
      </div>

      <Panel className="no-print mt-4 p-4 sm:p-6 lg:mt-6">
        <h2 className="display text-lg">If something happens</h2>
        <p className="mt-1 text-sm text-mauve">Agreed with your family when you joined, so nobody improvises at 2 am.</p>
        <ol className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
          {[
            ["Call an ambulance", [`${EMERGENCY.ambulance}. 999 if they can't come.`]],
            [`Call you and ${PEOPLE.neighbour.name.split(" ")[0]}`, [`${PEOPLE.neighbour.name} has the key.`, `${PEOPLE.neighbour.where}.`]],
            [
              "Go to the hospital",
              [`${EMERGENCY.hospital}. ${PEOPLE.manager.name.split(" ")[0]} or ${PEOPLE.backup.name.split(" ")[0]} goes if one of them can.`],
            ],
            ["Consent and deposit", [`${EMERGENCY.decision}.`, `${EMERGENCY.payer}.`]],
          ].map(([title, body], i) => (
            <li key={title as string} className="border-t-3 border-plum pt-2">
              <span className="block font-bold">
                {i + 1}. {title}
              </span>
              <span className="mt-1 block text-sm">
                {(body as string[]).map((sentence) => (
                  <span key={sentence}>{sentence} </span>
                ))}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-4 max-w-[70ch] text-sm font-semibold">
          We are not an ambulance or medical service, and we can't promise someone will be there within a set time.
        </p>
      </Panel>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title={`Replace ${call}'s card?`}>
        <p className="text-sm">
          The code on the current card stops working at once and shows only our desk number. The printed facts on the old card can still be read, so please
          destroy it.
        </p>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            Keep this card
          </Button>
          <Button variant="danger" onClick={replace}>
            Switch it off and make a new one
          </Button>
        </div>
      </Dialog>
    </>
  );
}
