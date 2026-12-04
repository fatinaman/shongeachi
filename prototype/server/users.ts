/*
  Accounts, for whoever runs the service. Nobody can sign up to a role on the site.

  npm run user -- list
  npm run user -- add <email> "<name>" <role> ["<title>"]     roles: owner member viewer carer desk lead admin
  npm run user -- disable <email>                              signs them out and stops sign in
  npm run user -- enable <email>
*/
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { ROLES, type Role } from "../src/data/rules.ts";
import { postgres, Store } from "./db.ts";

try {
  process.loadEnvFile(join(import.meta.dirname, "..", ".env.local"));
} catch {
  /* settings from the environment */
}
if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL first (see prototype/.env.example).");
  process.exit(1);
}

const TITLES: Record<Role, string> = { owner: "Family, owner", member: "Family member", viewer: "Family, viewer", carer: "Care manager", desk: "Desk operator", lead: "Care lead (nurse)", admin: "Administrator" };
const [command, contactArg, name, role, title] = process.argv.slice(2);
const contact = contactArg?.trim().toLowerCase();
const store = await Store.open(postgres(process.env.DATABASE_URL), { secret: process.env.APP_SECRET, sample: false });
const stamp = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 16);

try {
  if (command === "list") {
    const users = await store.all<{ contact: string; name: string; role: string; disabled: boolean }>("SELECT contact, name, role, disabled FROM users ORDER BY created_at, id");
    for (const u of users) console.log(`${u.contact.padEnd(32)} ${u.role.padEnd(7)} ${u.name}${u.disabled ? "  (disabled)" : ""}`);
  } else if (command === "add") {
    if (!contact || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) || !name || !(ROLES as readonly string[]).includes(role))
      throw new Error(`Usage: npm run user -- add <email> "<name>" <${ROLES.join("|")}> ["<title>"]`);
    await store.transaction(async () => {
      await store.run("INSERT INTO users (id, name, contact, role, title) VALUES (?,?,?,?,?)", randomUUID(), name, contact, role, title || TITLES[role as Role]);
      await store.audit(stamp, "Administrator (command line)", `Added the account ${contact} as ${role}`);
    });
    console.log(`Added ${contact} (${role}). They sign in with a code sent to that address.`);
  } else if (command === "disable" || command === "enable") {
    const disabled = command === "disable";
    await store.transaction(async () => {
      const { changes } = await store.run("UPDATE users SET disabled = ? WHERE contact = ?", disabled, contact ?? "");
      if (!changes) throw new Error(`No account for ${contact}.`);
      if (disabled) await store.run("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE contact = ?)", contact!);
      await store.audit(stamp, "Administrator (command line)", `${disabled ? "Disabled" : "Enabled"} the account ${contact}`);
    });
    console.log(`${disabled ? "Disabled" : "Enabled"} ${contact}.`);
  } else {
    console.log("npm run user -- list | add <email> \"<name>\" <role> [\"<title>\"] | disable <email> | enable <email>");
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await store.close();
}
