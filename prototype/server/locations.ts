/*
  Where companions are while on duty. A companion turns sharing on in their app; the phone sends
  its position every few minutes while the app is open. Only the latest one is kept, and turning
  sharing off deletes it. Only the office sees the map.
*/
import type { CompanionPosition } from "../src/data/types.ts";
import type { Store } from "./db.ts";
import { Failure } from "./http.ts";

const number = (value: unknown, min: number, max: number) => {
  const n = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(n) || n < min || n > max) throw new Failure(400, "The position could not be read. Try again.");
  return n;
};

export async function shareLocation(store: Store, userId: string, input: Record<string, unknown>, at: string) {
  const lat = number(input.lat, -90, 90);
  const lng = number(input.lng, -180, 180);
  // Rounded to about 10 metres: enough to plan with, no finer.
  const round = (n: number) => Math.round(n * 10_000) / 10_000;
  const accuracy = Math.round(number(input.accuracy ?? 0, 0, 100_000));
  await store.run(
    `INSERT INTO locations (user_id, lat, lng, accuracy, at) VALUES (?,?,?,?,?)
     ON CONFLICT (user_id) DO UPDATE SET lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, at = excluded.at`,
    userId,
    round(lat),
    round(lng),
    accuracy,
    at,
  );
}

export async function stopSharing(store: Store, userId: string) {
  await store.run("DELETE FROM locations WHERE user_id = ?", userId);
}

/** When this companion last shared, or "" when they aren't sharing. */
export async function sharingSince(store: Store, userId: string) {
  return (await store.one<{ at: string }>("SELECT at FROM locations WHERE user_id = ?", userId))?.at ?? "";
}

export async function companionPositions(store: Store): Promise<CompanionPosition[]> {
  const rows = await store.all<{ user_id: string; name: string; lat: number; lng: number; accuracy: number; at: string }>(
    "SELECT l.user_id, u.name, l.lat, l.lng, l.accuracy, l.at FROM locations l JOIN users u ON u.id = l.user_id WHERE u.role = 'carer' AND NOT u.disabled ORDER BY u.name",
  );
  return rows.map((r) => ({ userId: r.user_id, name: r.name, lat: Number(r.lat), lng: Number(r.lng), accuracy: r.accuracy, at: r.at }));
}
