/** @jsxImportSource react */
// Already in both languages, for whoever finds it.
/*
  What a neighbour or doctor sees after scanning the card. No login, no install.
  Bangla and English together, big call buttons, only the facts needed (UI-04, FR-32).
*/
import { Phone, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { Contact, Elder, ElderId, FamilyProfile, Medicine } from "../../data/types";
import { translate } from "../../i18n/translate";
import { dayMonth } from "../../lib/format";
import { api, useStore } from "../../state/store";
import { CallLink } from "../../components/Tel";

/** What the server gives for a card code. A current code gets that parent's emergency facts. */
interface Card {
  valid: boolean;
  elder?: ElderId;
  person?: Omit<Elder, "medicines">;
  emergency?: FamilyProfile["emergency"];
  contacts?: { family: Contact; neighbour: Contact };
  desk?: string;
  medicines?: Pick<Medicine, "name" | "timing">[];
  failed?: boolean;
}

const first = (name: string) => name.split(" ")[0];

function CallButton({ number, who, bangla, primary }: { number: string; who: string; bangla: string; primary?: boolean }) {
  return (
    <CallLink
      number={number}
      className={`flex min-h-16 w-full items-center gap-4 rounded-control px-4 py-2 text-left text-white ${primary ? "bg-rose" : "bg-plum"}`}
    >
      <Phone aria-hidden className="size-7 shrink-0" />
      <span className="min-w-0">
        <span className="block text-lg leading-tight font-bold">{who}</span>
        <span lang="bn" className="block text-base leading-tight">
          {bangla}
        </span>
        <span className="tnum block text-sm text-white/90">{number}</span>
      </span>
    </CallLink>
  );
}

function Fact({ en, bn, children }: { en: string; bn: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-line py-3">
      <dt className="font-bold">
        {en}{" "}
        <span lang="bn" className="ml-1 font-semibold text-mauve">
          {bn}
        </span>
      </dt>
      <dd className="mt-0.5 text-lg leading-snug">{children}</dd>
    </div>
  );
}

export function EmergencyPage() {
  const { token = "" } = useParams();
  const { user } = useStore();
  const [card, setCard] = useState<Card | null>(null);

  // The server checks the code and records the view (FR-33).
  useEffect(() => {
    let current = true;
    setCard(null);
    api<Card>(`/card/${encodeURIComponent(token)}`)
      .then((answer) => current && setCard(answer))
      .catch(() => current && setCard({ valid: false, failed: true }));
    return () => {
      current = false;
    };
  }, [token]);

  // Only for a family member checking their own card; a neighbour who scanned it has no use for it.
  const back = user && (
    <p className="mt-6 text-center">
      <Link to="/family/card" className="inline-flex min-h-11 items-center text-sm text-mauve underline">
        Back to the family app
      </Link>
    </p>
  );

  if (!card) {
    return (
      <main className="mx-auto max-w-md bg-white px-4 py-8">
        <p role="status">
          Loading <span lang="bn">লোড হচ্ছে</span>
        </p>
      </main>
    );
  }

  // Revoked and made-up codes get the same page, which reveals nothing about anyone.
  if (!card.valid || !card.person || !card.emergency || !card.contacts) {
    return (
      <main className="mx-auto max-w-md bg-white px-4 py-8">
        <h1 tabIndex={-1} className="display text-2xl">
          {card.failed ? "This page could not load" : "This card is no longer in use"}
        </h1>
        <p lang="bn" className="text-xl">
          {card.failed ? "পাতাটি খোলা যায়নি" : "এই কার্ডটি আর চালু নেই"}
        </p>
        <p className="mt-3 mb-4">Call our desk and we will help.</p>
        {card.desk && <CallButton primary who="Call the desk" bangla="ডেস্কে ফোন করুন" number={card.desk} />}
        <div className="mt-3">
          <CallButton primary who="Ambulance, national line" bangla="অ্যাম্বুলেন্স" number="999" />
        </div>
        {back}
      </main>
    );
  }

  const e = card.person;
  const EMERGENCY = card.emergency;
  const { family, neighbour } = card.contacts;
  // The Bangla line is read from the dictionary; names with no entry stay as written.
  const bangla = (words: string[]) => words.map((w) => translate(w)).join(", ");

  return (
    <main className="mx-auto min-h-dvh max-w-md bg-white pb-8">
      <header className="bg-rose px-4 py-4 text-white">
        <p className="display text-xl">
          Emergency information{" "}
          <span lang="bn" className="ml-1">
            জরুরি তথ্য
          </span>
        </p>
        <h1 tabIndex={-1} className="display mt-1 text-3xl">
          {e.name}, {e.age}
        </h1>
        <p lang="bn" className="text-xl">
          {e.banglaName}
        </p>
      </header>

      <div className="space-y-3 px-4 pt-4">
        <p className="flex items-start gap-3 rounded-control border-3 border-rose px-4 py-3 text-xl leading-snug font-bold">
          <TriangleAlert aria-hidden className="mt-1 size-6 shrink-0 text-rose" />
          <span>
            Allergy: {e.allergies.join(", ") || "none known"}
            <span lang="bn" className="block">
              অ্যালার্জি: {e.allergies.length ? bangla(e.allergies) : "জানা নেই"}
            </span>
          </span>
        </p>

        <CallButton primary who="Ambulance, national line" bangla="অ্যাম্বুলেন্স" number="999" />
        {family.phone && (
          <CallButton
            who={`Call ${first(family.name)}, ${(family.where ?? "family").split(",")[0].toLowerCase()}`}
            bangla="পরিবারকে ফোন করুন"
            number={family.phone}
          />
        )}
        {neighbour.phone && <CallButton who={`Call ${first(neighbour.name)}, neighbour`} bangla="প্রতিবেশীকে ফোন করুন" number={neighbour.phone} />}
        {card.desk && <CallButton who="Call Shongeachi desk" bangla="সঙ্গে আছি ডেস্ক" number={card.desk} />}

        <dl>
          {e.conditions.length > 0 && (
            <Fact en="Conditions" bn="রোগ">
              {e.conditions.join(", ")}
            </Fact>
          )}
          <Fact en="Medicines" bn="ওষুধ">
            <ul>
              {card.medicines?.map((m) => (
                <li key={m.name}>
                  {m.name}, {m.timing.toLowerCase()}
                </li>
              ))}
              {!card.medicines?.length && <li>None recorded with us</li>}
            </ul>
          </Fact>
          {EMERGENCY.hospital && (
            <Fact en="Hospital" bn="হাসপাতাল">
              {EMERGENCY.hospital}
              <span className="block text-base">{EMERGENCY.hospitalRoute}</span>
            </Fact>
          )}
          {EMERGENCY.ambulance && (
            <Fact en="Private ambulance" bn="অ্যাম্বুলেন্স সেবা">
              {EMERGENCY.ambulance}
            </Fact>
          )}
          {EMERGENCY.keyHolder && (
            <Fact en="Spare key" bn="বাড়তি চাবি">
              {EMERGENCY.keyHolder}
            </Fact>
          )}
          <Fact en="Who decides" bn="সিদ্ধান্ত নেবেন">
            {EMERGENCY.decision}
          </Fact>
          <Fact en="Who pays" bn="খরচ দেবেন">
            {EMERGENCY.payer}
          </Fact>
        </dl>

        <p className="border-t border-line pt-3 text-sm text-mauve">
          Opening this page was recorded and the family has been told. Only emergency facts are shown,{" "}
          {EMERGENCY.confirmed ? `last confirmed ${dayMonth(EMERGENCY.confirmed)} ${EMERGENCY.confirmed.slice(0, 4)}.` : "not yet confirmed with the family."}
        </p>
      </div>
      {back}
    </main>
  );
}
