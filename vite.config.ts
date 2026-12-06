import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { join } from "node:path";
import { defineConfig, loadEnv } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { backend } from "./server/plugin.ts";
import { supabaseFrom } from "./server/config.ts";

// The production build is one self-contained HTML file (scripts, styles and fonts inlined).
// It needs the server for its data: `npm start`, `npm run dev` or `npm run preview`.
export default defineConfig(({ mode }) => {
  // Read from .env.local. No VITE_ prefix, so these never reach the browser code.
  const env = loadEnv(mode, import.meta.dirname, ["GEMINI_", "DEMO_MODE", "DATABASE_URL", "APP_SECRET", "BREVO_", "MAIL_FROM", "SUPABASE_"]);
  return {
    base: "./",
    resolve: { alias: { "~i18n": join(import.meta.dirname, "src", "i18n") } },
    plugins: [
      // Every element is built through src/i18n, which shows it in Bangla when that is chosen.
      react({ jsxImportSource: "~i18n" }),
      tailwindcss(),
      viteSingleFile(),
      backend({
        databaseUrl: env.DATABASE_URL ?? "",
        secret: env.APP_SECRET || undefined,
        mail: { brevoKey: env.BREVO_API_KEY ?? "", from: env.MAIL_FROM ?? "" },
        supabase: supabaseFrom(env),
        reader: { key: env.GEMINI_API_KEY ?? "", model: env.GEMINI_MODEL ?? "" },
        demo: env.DEMO_MODE !== "0",
      }),
    ],
    // The dev server must never hand out the database, the secret or the key.
    server: { port: 5173, fs: { deny: [".env", ".env.*", "*.{crt,pem,key,db,db-wal,db-shm}", "**/.git/**", "**/server/**"] } },
  };
});
