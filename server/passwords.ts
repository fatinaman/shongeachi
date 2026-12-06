/*
  Passwords (NFR-13): scrypt, a salted slow hash built into Node. Stored as
  "scrypt$<N>$<salt>$<hash>", so the cost can be raised later without breaking old ones.
*/
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";

const scrypt = (password: string, salt: Buffer, length: number, options: ScryptOptions) =>
  new Promise<Buffer>((done, fail) => scryptCallback(password, salt, length, options, (error, key) => (error ? fail(error) : done(key))));

const COST = 16384;
const LENGTH = 32;
export const MIN_PASSWORD = 8;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password.normalize("NFKC"), salt, LENGTH, { N: COST, r: 8, p: 1 });
  return `scrypt$${COST}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

/** A hash to compare against when there is no account, so the answer takes as long either way. */
let decoy: Promise<string> | undefined;

export async function checkPassword(password: string, stored: string | null | undefined) {
  const real = typeof stored === "string" && stored.startsWith("scrypt$");
  const [, cost, salt, hash] = (real ? stored : await (decoy ??= hashPassword(randomBytes(12).toString("hex")))).split("$");
  const expected = Buffer.from(hash, "base64url");
  const given = await scrypt(password.normalize("NFKC"), Buffer.from(salt, "base64url"), expected.length, { N: Number(cost), r: 8, p: 1 });
  return timingSafeEqual(given, expected) && real;
}

/** Why a new password is not good enough, or "" if it is. */
export function weakPassword(password: string, contact = "") {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > 200) return "Use at most 200 characters.";
  const local = contact.split("@")[0].toLowerCase();
  if (local.length >= 4 && password.toLowerCase().includes(local)) return "Don't use your email address in your password.";
  if (/^(.)\1+$/.test(password) || ["password", "12345678", "123456789", "qwertyui", "shongeachi"].includes(password.toLowerCase()))
    return "That password is too easy to guess.";
  return "";
}
