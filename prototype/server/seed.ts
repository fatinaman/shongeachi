/*
  `npm run seed`: creates the database with sample data if it is not there yet, and adds any
  missing sample or test account. Safe to run any number of times. The server does the same on start.
*/
import { join } from "node:path";
import { Store, USERS } from "./db.ts";

const dir = process.env.DATA_DIR || join(import.meta.dirname, "data");
const store = new Store(dir);
const rows = store.all<{ contact: string; role: string }>("SELECT contact, role FROM users ORDER BY rowid");
console.log(`Database ready in ${dir} with ${rows.length} accounts.`);
for (const u of USERS.filter((u) => u.id.startsWith("test"))) console.log(`  ${u.contact.padEnd(22)} role: ${u.role}`);
store.db.close();
