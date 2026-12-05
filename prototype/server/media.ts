/*
  Voice notes from visits and photos of receipts. They arrive with the record they belong to
  (visit.save, expense.add), so a record sent twice from the offline queue keeps one copy.
  The files stay in the database; the office can find, play and download them for any family.
*/
import type { Store } from "./db.ts";
import { Failure } from "./http.ts";
import type { Role } from "../src/data/rules.ts";
import type { MediaItem, MediaKind } from "../src/data/types.ts";

const TYPES: Record<MediaKind, { mimes: string[]; max: number; label: string }> = {
  voice: { mimes: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac", "audio/wav", "audio/x-m4a"], max: 3 * 1024 * 1024, label: "voice note" },
  receipt: { mimes: ["image/jpeg", "image/png", "image/webp", "application/pdf"], max: 6 * 1024 * 1024, label: "receipt" },
};

/** Who may play or open each kind, once they may open the family. */
export const MEDIA_ROLES: Record<MediaKind, Role[]> = {
  voice: ["owner", "member", "viewer", "carer", "desk", "lead", "admin"],
  receipt: ["owner", "member", "carer", "desk", "admin"],
};

const EXTENSION: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** The file sent with a record, `{ mimeType, data }` in base64, or undefined when none was sent. */
export function fileOf(value: unknown, kind: MediaKind) {
  if (value === undefined || value === null || value === "") return undefined;
  const v = value as { mimeType?: unknown; data?: unknown };
  // "audio/webm;codecs=opus" is stored as "audio/webm".
  const mime = typeof v.mimeType === "string" ? v.mimeType.split(";")[0].trim().toLowerCase() : "";
  const type = TYPES[kind];
  if (!type.mimes.includes(mime)) throw new Failure(400, `That ${type.label} is not a file type we keep.`);
  const body = typeof v.data === "string" ? Buffer.from(v.data, "base64") : Buffer.alloc(0);
  if (!body.length) throw new Failure(400, `The ${type.label} is empty. Record or choose it again.`);
  if (body.length > type.max) throw new Failure(413, `That ${type.label} is too large. Keep it under ${type.max / 1024 / 1024} MB.`);
  return { mime, body };
}

export async function addMedia(
  store: Store,
  m: { family: string; kind: MediaKind; ref: string; elder: string; about: string; by: string; at: string; file: { mime: string; body: Buffer } },
) {
  const id = `m-${crypto.randomUUID().slice(0, 12)}`;
  await store.run(
    "INSERT INTO media (id, family_id, kind, ref, elder, about, mime, size, body, by_name, at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    id,
    m.family,
    m.kind,
    m.ref,
    m.elder,
    m.about,
    m.file.mime,
    m.file.body.length,
    m.file.body,
    m.by,
    m.at,
  );
  return id;
}

type Row = {
  id: string;
  family_id: string;
  family: string;
  kind: MediaKind;
  ref: string;
  elder: string;
  about: string;
  mime: string;
  size: number;
  by_name: string;
  at: string;
};
const item = (r: Row): MediaItem => ({
  id: r.id,
  familyId: r.family_id,
  family: r.family,
  kind: r.kind,
  ref: r.ref,
  elder: r.elder,
  about: r.about,
  mime: r.mime,
  size: r.size,
  by: r.by_name,
  at: r.at,
});
const COLUMNS = "m.id, m.family_id, f.name AS family, m.kind, m.ref, m.elder, m.about, m.mime, m.size, m.by_name, m.at";

/** One family's files the person may see, newest first. Without the files themselves. */
export async function familyMedia(store: Store, family: string, role: Role) {
  const kinds = (Object.keys(MEDIA_ROLES) as MediaKind[]).filter((k) => MEDIA_ROLES[k].includes(role));
  if (!kinds.length) return [];
  const rows = await store.all<Row>(
    `SELECT ${COLUMNS} FROM media m JOIN families f ON f.id = m.family_id WHERE m.family_id = ? ORDER BY m.at DESC, m.id LIMIT 200`,
    family,
  );
  return rows.filter((r) => kinds.includes(r.kind)).map(item);
}

/** Every family's files, for the office. */
export async function allMedia(store: Store) {
  return (await store.all<Row>(`SELECT ${COLUMNS} FROM media m JOIN families f ON f.id = m.family_id ORDER BY m.at DESC, m.id LIMIT 500`)).map(item);
}

/** One file, if this person may have it. Opening it is recorded. */
export async function mediaFile(store: Store, user: { id: string; name: string; role: Role }, id: string, at: string) {
  const row = await store.one<{ family_id: string; kind: MediaKind; about: string; mime: string; body: Buffer | Uint8Array; at: string; family: string }>(
    "SELECT m.family_id, m.kind, m.about, m.mime, m.body, m.at, f.name AS family FROM media m JOIN families f ON f.id = m.family_id WHERE m.id = ?",
    id,
  );
  // The same answer whether it doesn't exist or isn't theirs.
  if (!row || !MEDIA_ROLES[row.kind].includes(user.role) || !(await store.canOpen(user, row.family_id))) throw new Failure(404, "Not found.");
  await store.audit(at, user.name, `${row.kind === "voice" ? "Played a voice note" : "Opened a receipt photo"}: ${row.about}`, row.family_id);
  const name = `${row.family.replace(/ family$/i, "").replace(/[^A-Za-z0-9]+/g, "-")}-${row.kind}-${row.at.slice(0, 10)}.${EXTENSION[row.mime] ?? "bin"}`;
  return { body: Buffer.from(row.body), mime: row.mime, name };
}
