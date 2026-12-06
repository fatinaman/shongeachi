/*
  A family's parents, home, contacts and emergency plan, as label and value pairs. The office
  sees it for every family; the family sees its own on its profile page.
*/
import type { ReactNode } from "react";
import { PHONE_USE, VISIT_LENGTHS } from "../data/booking";
import type { Elder, FamilyProfile } from "../data/types";
import { Contact, Tel, WithTel } from "./Tel";

/** Each one on its own, so each is translated: "Diabetes, Cataract, right eye". */
export function List({ items, lines = false }: { items: string[]; lines?: boolean }) {
  return (
    <>
      {items.map((item, i) => (
        <span key={`${item}-${i}`} className={lines ? "block" : undefined}>
          <span>{item}</span>
          {!lines && i < items.length - 1 && ", "}
        </span>
      ))}
    </>
  );
}

export function Pairs({ rows, wide = false }: { rows: [string, ReactNode][]; wide?: boolean }) {
  return (
    <dl className={`grid ${wide ? "grid-cols-[11rem_minmax(0,1fr)]" : "grid-cols-[9rem_minmax(0,1fr)]"} gap-x-3 gap-y-1 text-sm`}>
      {rows
        .filter((r) => Boolean(r[1]))
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-mauve">{k}</dt>
            <dd className="break-words whitespace-pre-line">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

export function ParentDetails({ elder, title }: { elder: Elder; title: string }) {
  return (
    <div>
      <h4 className="mb-1 font-semibold">{title}</h4>
      <Pairs
        rows={[
          ["Name", `${elder.name} (${elder.call}), ${elder.age}`],
          ["Phone", elder.phone && <Tel number={elder.phone} />],
          ["Conditions", elder.conditions.length ? <List items={elder.conditions} /> : "None recorded"],
          ["Allergies", elder.allergies.length ? <List items={elder.allergies} /> : "None recorded"],
          ["Moving about", elder.mobility],
          ["Memory", elder.memory],
          ["Help needed", elder.assistance?.length ? <List items={elder.assistance} /> : undefined],
          ["Special care", elder.instructions.length ? <List items={elder.instructions} lines /> : undefined],
          ["Phone use", PHONE_USE.find((p) => p.level === elder.techLevel)?.label],
        ]}
      />
    </div>
  );
}

export function FamilyDetails({ profile }: { profile: FamilyProfile }) {
  const { family, people, elders, emergency, service } = profile;
  const contact = (c: { name: string; phone: string; where?: string }) => (c.name ? <Contact c={c} /> : undefined);
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <ParentDetails elder={elders.amma} title="Mother" />
      <ParentDetails elder={elders.abba} title="Father" />
      <div>
        <h4 className="mb-1 font-semibold">Home and contacts</h4>
        <Pairs
          rows={[
            ["Home", family.home],
            ["Landmark", profile.landmark],
            ["Owner", contact(people.daughter)],
            ["Family", contact(people.son)],
            ["Neighbour", contact(people.neighbour)],
          ]}
        />
      </div>
      <div>
        <h4 className="mb-1 font-semibold">Emergency plan</h4>
        <Pairs
          rows={[
            ["Hospital", emergency.hospital || "Not chosen yet"],
            ["Ambulance", emergency.ambulance && <WithTel text={emergency.ambulance} />],
            ["Key holder", emergency.keyHolder],
            ["Decides", emergency.decision],
            ["Pays", emergency.payer],
          ]}
        />
      </div>
      {service && (
        <div className="md:col-span-2">
          <h4 className="mb-1 font-semibold">Asked for when booking</h4>
          <Pairs
            rows={[
              ["Visits", VISIT_LENGTHS.find((v) => v.id === service.visitLength)?.label],
              ["Extra hours a month", service.extraHours ? String(service.extraHours) : undefined],
              ["Time of day", service.timeOfDay],
              ["Companion", service.companionGender],
              ["Notes", service.notes],
            ]}
          />
        </div>
      )}
    </div>
  );
}
