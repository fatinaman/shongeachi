/*
  `npm run migrate`        brings the database tables up to date (the server also does this on start).
  `npm run seed`           also adds the sample family and the sample and test accounts, for demo use.
                           Never run it on a database real families use.
*/
import { join } from "node:path";
import { postgres, Store, USERS } from "./db.ts";

try {
  process.loadEnvFile(join(import.meta.dirname, "..", ".env.local"));
} catch {
  /* settings from the environment */
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL first (see prototype/.env.example).");
  process.exit(1);
}

const sample = process.argv.includes("--sample");
const store = await Store.open(postgres(url), { secret: process.env.APP_SECRET, sample });
const { n } = (await store.one<{ n: number }>("SELECT COUNT(*) AS n FROM users"))!;
console.log(`Database ready, with ${n} accounts.`);
if (sample) for (const u of USERS.filter((u) => u.id.startsWith("test"))) console.log(`  ${u.contact.padEnd(22)} role: ${u.role}`);
await store.close();
