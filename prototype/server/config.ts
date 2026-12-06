/*
  Settings, read once from the environment (and prototype/.env.local when there is one).
  With NODE_ENV=production the server refuses to start unless everything a deployment needs is set.
*/
import type { ReaderConfig } from "./documents.ts";
import type { MailConfig } from "./mail.ts";
import type { SupabaseConfig } from "./supabaseAuth.ts";

export interface Config {
  production: boolean;
  databaseUrl: string;
  /** Sample data, demo sign-in and the prototype controls. Never on for real families. */
  demo: boolean;
  /** Where people open the site, such as https://app.example.com. Only pages from here may use the API. */
  publicUrl: string | null;
  /** Signs emergency card codes. Without it a secret is made once and kept in the database. */
  secret?: string;
  host: string;
  port: number;
  /** Behind a proxy or load balancer, the client's address comes from X-Forwarded-For. */
  trustProxy: boolean;
  reader: ReaderConfig;
  mail: MailConfig;
  /** Sign-in through Supabase Auth, when all three are set. */
  supabase: SupabaseConfig | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === "production";
  const flag = (value: string | undefined, fallback: boolean) =>
    value === undefined || value === "" ? fallback : value !== "0" && value.toLowerCase() !== "false";
  const config: Config = {
    production,
    databaseUrl: env.DATABASE_URL ?? "",
    demo: flag(env.DEMO_MODE, !production),
    publicUrl: env.PUBLIC_URL ? new URL(env.PUBLIC_URL).origin : null,
    secret: env.APP_SECRET || undefined,
    host: env.HOST || (production ? "0.0.0.0" : "127.0.0.1"),
    port: Number(env.PORT) || 4173,
    trustProxy: flag(env.TRUST_PROXY, production),
    reader: { key: env.GEMINI_API_KEY ?? "", model: env.GEMINI_MODEL ?? "" },
    mail: { brevoKey: env.BREVO_API_KEY ?? "", from: env.MAIL_FROM ?? "" },
    supabase: supabaseFrom(env),
  };

  const missing: string[] = [];
  if (!config.databaseUrl) missing.push("DATABASE_URL (the Postgres connection string)");
  if (production) {
    if (!config.publicUrl?.startsWith("https://")) missing.push("PUBLIC_URL (the site's https:// address)");
    if (!config.secret || config.secret.length < 32) missing.push("APP_SECRET (at least 32 random characters)");
    // Supabase Auth emails sign-in codes and links itself.
    if (!config.demo && !config.supabase && !(config.mail.brevoKey && config.mail.from))
      missing.push("SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY, or BREVO_API_KEY and MAIL_FROM (to email sign-in links and codes)");
  }
  if (missing.length) throw new Error(`Missing settings:\n  ${missing.join("\n  ")}\nSee prototype/.env.example.`);
  return config;
}

/** Supabase Auth settings, or null unless the address and both keys are set. */
export function supabaseFrom(env: NodeJS.ProcessEnv): SupabaseConfig | null {
  const url = env.SUPABASE_URL ?? "";
  const anonKey = env.SUPABASE_ANON_KEY ?? "";
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  return url && anonKey && serviceKey ? { url, anonKey, serviceKey } : null;
}
