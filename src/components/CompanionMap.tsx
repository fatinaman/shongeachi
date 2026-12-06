/*
  Office, administrator: where companions on duty are, on an OpenStreetMap map, with the
  families' homes. A position older than 15 minutes is greyed: the phone stopped sending
  (the app was closed, or sharing was turned off without a signal). The list under the map
  says the same in words.
*/
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { AREAS, LEVELS, MAX_ELDERS } from "../data/companions";
import type { CarerAdmin, CompanionPosition, FamilyAdmin } from "../data/types";
import { translate } from "../i18n/translate";
import { atDhaka, minutesBetween, time } from "../lib/format";
import { useStore } from "../state/store";
import { cx, PanelHeader } from "./ui";

const STALE_MINUTES = 15;
const DHAKA: L.LatLngTuple = [23.7808, 90.3792];
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim() || "#49405b";

/** The area named in the family's address, placed at the area's centre. */
export function familySpot(f: Pick<FamilyAdmin, "profile">) {
  return AREAS.find((a) => f.profile.family.home.toLowerCase().includes(a.name.toLowerCase()));
}

const age = (p: CompanionPosition, now: string) => minutesBetween(p.at, now);
const seen = (minutes: number) => (minutes < 1 ? "Just now" : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`);

function useLeafletMap(positions: CompanionPosition[], carers: CarerAdmin[], families: FamilyAdmin[], now: string) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!box.current || map.current) return;
    map.current = L.map(box.current, { center: DHAKA, zoom: 12, scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      // The site sends no referrer; OpenStreetMap's tile servers ask for one.
      referrerPolicy: "strict-origin-when-cross-origin",
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layer.current;
    if (!group || !map.current) return;
    group.clearLayers();
    const plum = css("plum");
    const amber = css("amber");
    const grey = css("plum-mid");
    const points: L.LatLngTuple[] = [];

    for (const f of families) {
      const spot = familySpot(f);
      if (!spot) continue;
      L.circleMarker([spot.lat, spot.lng], { radius: 6, color: css("amber-ink"), weight: 1.5, fillColor: amber, fillOpacity: 0.85 })
        .bindTooltip(`${translate(f.name)}, ${translate(spot.name)}`)
        .addTo(group);
      points.push([spot.lat, spot.lng]);
    }
    for (const p of positions) {
      const stale = age(p, now) > STALE_MINUTES;
      const carer = carers.find((c) => c.id === p.userId);
      const tone = stale ? grey : plum;
      if (p.accuracy > 40) L.circle([p.lat, p.lng], { radius: p.accuracy, color: tone, weight: 1, fillOpacity: 0.08, interactive: false }).addTo(group);
      const popup = document.createElement("div");
      popup.append(
        Object.assign(document.createElement("strong"), { textContent: p.name }),
        Object.assign(document.createElement("div"), {
          // Leaflet draws these outside React, so they are translated here.
          textContent: [
            LEVELS.find((l) => l.id === carer?.profile.level)?.label,
            carer && `${carer.elders} of ${MAX_ELDERS} parents`,
            seen(age(p, now)),
            `Within about ${p.accuracy} m`,
          ]
            .filter((x): x is string => Boolean(x))
            .map(translate)
            .join(". "),
        }),
      );
      L.circleMarker([p.lat, p.lng], { radius: 9, color: css("cream"), weight: 2.5, fillColor: tone, fillOpacity: 1 })
        .bindTooltip(p.name.split(" ")[0], { permanent: true, direction: "top", offset: [0, -8], className: stale ? "map-label map-label-stale" : "map-label" })
        .bindPopup(popup)
        .addTo(group);
      points.push([p.lat, p.lng]);
    }
    if (points.length) map.current.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 14 });
  }, [positions, carers, families, now]);

  return box;
}

export function CompanionMap() {
  const { state, nowStamp } = useStore();
  const box = useLeafletMap(state.positions, state.carers, state.allFamilies, nowStamp);
  const off = state.carers.filter((c) => !state.positions.some((p) => p.userId === c.id));

  return (
    <>
      <PanelHeader title="Companions on duty" aside={<span className="text-xs text-mauve">Shared from their phones while the app is open</span>} />
      <div className="px-4 sm:px-6">
        <div
          ref={box}
          className="h-80 overflow-hidden rounded-control border border-line sm:h-96"
          role="img"
          aria-label="Map of Dhaka with companions on duty and families' homes"
        />
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mauve">
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-full bg-plum" aria-hidden /> Sharing now
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-full bg-plum-mid" aria-hidden /> {`Nothing for over ${STALE_MINUTES} minutes`}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-full bg-amber" aria-hidden /> A family's area
          </span>
        </p>
      </div>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {state.positions.map((p) => {
          const minutes = age(p, nowStamp);
          const nearest = [...AREAS].sort((a, b) => Math.hypot(a.lat - p.lat, a.lng - p.lng) - Math.hypot(b.lat - p.lat, b.lng - p.lng))[0];
          return (
            <li key={p.userId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm sm:px-6">
              {/* "near" and the time are separate pieces, for the translation. */}
              <span>
                <span className="font-semibold">{p.name}</span> <span className="text-mauve">{`Near ${nearest.name}`}</span>
              </span>
              <span className={cx("tnum", minutes > STALE_MINUTES ? "font-semibold text-rose" : "text-mauve")}>
                <span>{seen(minutes)}</span>, <span>{time(atDhaka(p.at.slice(0, 10), p.at.slice(11)))}</span>
              </span>
            </li>
          );
        })}
        {off.length > 0 && (
          <li className="px-4 py-2.5 text-sm text-mauve sm:px-6">
            <span>Not sharing now:</span>{" "}
            {off.map((c, i) => (
              <span key={c.id}>
                <span>{c.name}</span>
                {i < off.length - 1 && ", "}
              </span>
            ))}
          </li>
        )}
      </ul>
    </>
  );
}
