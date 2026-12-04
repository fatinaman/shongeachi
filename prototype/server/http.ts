/* Small helpers for the Node HTTP server: errors, JSON in and out, and checks on who is asking. */
import type { IncomingMessage, ServerResponse } from "node:http";

export class Failure extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function send(res: ServerResponse, status: number, body: object, headers: Record<string, string | string[]> = {}) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers });
  res.end(JSON.stringify(body));
}

export async function readJson(req: IncomingMessage, limit: number): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new Failure(413, "That file is too large. Use one under 6 MB.");
    chunks.push(chunk as Buffer);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    /* falls through */
  }
  throw new Failure(400, "The request could not be understood.");
}

/*
  Only this computer's own pages may use the API: the Host must be local (stops DNS rebinding),
  a browser's Origin must match it, and writes must be JSON (stops cross-site form posts).
*/
export function checkSource(req: IncomingMessage) {
  const host = req.headers.host ?? "";
  const origin = req.headers.origin;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const sameOrigin = !origin || origin === `http://${host}`;
  const jsonWrite = req.method === "GET" || req.headers["content-type"]?.startsWith("application/json");
  if (!local || !sameOrigin || !jsonWrite) throw new Failure(403, "Not allowed.");
}

export function cookie(req: IncomingMessage, name: string) {
  return req.headers.cookie
    ?.split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === name)?.[1];
}

const hits = new Map<string, number[]>();

/** At most `max` tries a minute for each key. */
export function limit(key: string, max: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= max) throw new Failure(429, "Too many tries. Wait a minute and try again.");
  recent.push(now);
  hits.set(key, recent);
}

/* ---------- Checking what the browser sends ---------- */

export function text(value: unknown, max: number, missing?: string): string {
  const result = typeof value === "string" ? value.trim().slice(0, max) : "";
  if (!result && missing) throw new Failure(400, missing);
  return result;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) return value as T;
  throw new Failure(400, "The request could not be understood.");
}

export function amount(value: unknown, missing = "Enter an amount."): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) throw new Failure(400, missing);
  return Math.round(n);
}

export function date(value: unknown, missing: string): string {
  const result = typeof value === "string" ? value : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || Number.isNaN(Date.parse(result))) throw new Failure(400, missing);
  return result;
}

export const rows = (value: unknown, max = 40) => (Array.isArray(value) ? (value.slice(0, max) as Record<string, unknown>[]) : []);
