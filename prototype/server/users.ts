/*
  Accounts, for whoever runs the service. Nobody can sign up to a role on the site.

  npm run user -- list
  npm run user -- add <email> "<name>" <role> ["<title>"]     roles: owner member viewer carer desk lead admin
  npm run user -- disable <email>                              signs them out and stops sign in
  npm run user -- enable <email>
  npm run user -- families                                     each family, its people and care managers
  npm run user -- join <email> <family>                        a family account joins a family
  npm run user -- assign <email> <family> [main]               a care manager serves a family (main or backup)
  npm run user -- unassign <email> <family>

  New families are added in the office screen (Office, Accounts), with their owner's account.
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

const TITLES: Record<Role, string> = {
  owner: "Family, owner",
  member: "Family member",
  viewer: "Family, viewer",
  carer: "Care manager",
  desk: "Desk operator",
  lead: "Care lead (nurse)",
  admin: "Administrator",
};
const [command, contactArg, name, role, title] = process.argv.slice(2);
const contact = contactArg?.trim().toLowerCase();
const store = await Store.open(postgres(process.env.DATABASE_URL), { secret: process.env.APP_SECRET, sample: false });
const stamp = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 16);

try {
  if (command === "list") {
    const users = await store.all<{ contact: string; name: string; role: string; disabled: boolean }>(
      "SELECT contact, name, role, disabled FROM users ORDER BY created_at, id",
    );
    for (const u of users) console.log(`${u.contact.padEnd(32)} ${u.role.padEnd(7)} ${u.name}${u.disabled ? "  (disabled)" : ""}`);
  } else if (command === "add") {
    if (!contact || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) || !name || !(ROLES as readonly string[]).includes(role))
      throw new Error(`Usage: npm run user -- add <email> "<name>" <${ROLES.join("|")}> ["<title>"]`);
    await store.transaction(async () => {
      await store.run(
        "INSERT INTO users (id, name, contact, role, title) VALUES (?,?,?,?,?)",
        randomUUID(),
        name,
        contact,
        role,
        title || TITLES[role as Role],
      );
      await store.audit(stamp, "Administrator (command line)", `Added the account ${contact} as ${role}`);
    });
    console.log(`Added ${contact} (${role}). They sign in with an emailed link, then choose a password.`);
  } else if (command === "disable" || command === "enable") {
    const disabled = command === "disable";
    await store.transaction(async () => {
      const { changes } = await store.run("UPDATE users SET disabled = ? WHERE contact = ?", disabled, contact ?? "");
      if (!changes) throw new Error(`No account for ${contact}.`);
      if (disabled) await store.run("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE contact = ?)", contact!);
      await store.audit(stamp, "Administrator (command line)", `${disabled ? "Disabled" : "Enabled"} the account ${contact}`);
    });
    console.log(`${disabled ? "Disabled" : "Enabled"} ${contact}.`);
  } else if (command === "families") {
    for (const f of await store.familiesForOffice()) {
      console.log(`${f.id}  ${f.name}`);
      for (const m of f.members) console.log(`    ${m.role.padEnd(7)} ${m.name} <${m.contact}>`);
      for (const c of f.companions) console.log(`    ${(c.main ? "main" : "backup").padEnd(7)} ${c.name}`);
    }
  } else if (command === "join" || command === "assign" || command === "unassign") {
    const familyId = name ?? "";
    await store.transaction(async () => {
      const user = await store.one<{ id: string; role: Role }>("SELECT id, role FROM users WHERE contact = ?", contact ?? "");
      if (!user) throw new Error(`No account for ${contact}.`);
      const family = await store.one<{ name: string }>("SELECT name FROM families WHERE id = ?", familyId);
      if (!family) throw new Error(`No family "${familyId}". See npm run user -- families.`);
      const carer = user.role === "carer";
      if (command === "join") {
        if (!["owner", "member", "viewer"].includes(user.role))
          throw new Error("Only family accounts (owner, member, viewer) join a family. Use assign for care managers.");
        await store.run("INSERT INTO family_members (family_id, user_id) VALUES (?,?) ON CONFLICT DO NOTHING", familyId, user.id);
      } else if (!carer) throw new Error("Only care manager accounts are assigned to families.");
      else if (command === "assign") await store.assignCarer(familyId, user.id, role === "main", stamp.slice(0, 10));
      else await store.run("DELETE FROM carer_assignments WHERE family_id = ? AND user_id = ?", familyId, user.id);
      const what = command === "join" ? "Added" : command === "assign" ? `Made ${role === "main" ? "main care manager" : "backup care manager"}:` : "Took off";
      await store.audit(stamp, "Administrator (command line)", `${what} ${contact} ${command === "unassign" ? "from" : "for"} the ${family.name}`, familyId);
    });
    console.log(`Done. ${contact}, ${familyId}.`);
  } else {
    console.log(
      "npm run user -- list | add | disable | enable | families | join <email> <family> | assign <email> <family> [main] | unassign <email> <family>",
    );
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await store.close();
}
