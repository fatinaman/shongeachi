/* `npm start`: serves the built page and the API, without Vite. The same command runs in production. */
import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { createApi, LONGEST_SESSION } from "./api.ts";
import { loadConfig } from "./config.ts";
import { postgres, Store } from "./db.ts";
import { canMail } from "./mail.ts";

const root = join(import.meta.dirname, "..");
try {
  process.loadEnvFile(join(root, ".env.local"));
} catch {
  /* Deployments set their settings in the environment instead. */
}

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

const page = join(root, "dist", "index.html");
if (!existsSync(page)) {
  console.error("Build the page first: npm run build");
  process.exit(1);
}

const store = await Store.open(postgres(config.databaseUrl), { secret: config.secret, sample: config.demo });
const api = createApi({
  store,
  reader: config.reader,
  demo: config.demo,
  publicUrl: config.publicUrl,
  trustProxy: config.trustProxy,
  mail: config.mail,
  supabase: config.supabase,
});

const headers: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "no-referrer",
  // The site itself may use the microphone (visit voice notes) and location (companions on duty).
  "Permissions-Policy": "geolocation=(self), microphone=(self), payment=()",
  ...(config.publicUrl?.startsWith("https://") ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } : {}),
};

const server = createServer((req, res) => {
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  const path = (req.url ?? "/").split("?")[0];
  // For the hosting platform's health check: answers only when the database does.
  if (path === "/healthz") {
    store
      .one("SELECT 1")
      .then(() => res.writeHead(200, { "Content-Type": "text/plain" }).end("ok"))
      .catch(() => res.writeHead(503, { "Content-Type": "text/plain" }).end("database unavailable"));
    return;
  }
  api(req, res, () => {
    if ((req.method !== "GET" && req.method !== "HEAD") || path !== "/") {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not found");
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    if (req.method === "HEAD") return res.end();
    createReadStream(page).pipe(res);
  });
});
server.requestTimeout = 60_000;

// Old sign-in codes and sessions are removed every 10 minutes.
const sweep = setInterval(() => store.sweep(LONGEST_SESSION).catch((error: Error) => console.error("[sweep]", error.message)), 10 * 60_000);
sweep.unref();

server.listen(config.port, config.host, () => {
  console.log(`Shongeachi on http://${config.host === "0.0.0.0" ? "localhost" : config.host}:${config.port}${config.demo ? "  (demo mode)" : ""}`);
  if (!config.demo && !canMail(config.mail)) console.warn("No mail service: sign-in links and codes are printed here. Set BREVO_API_KEY and MAIL_FROM.");
  if (!config.reader.key) console.warn("No GEMINI_API_KEY: reading prescriptions and receipts is switched off.");
});

// The platform stops the server with SIGTERM: finish what is running, then close the database.
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.once(signal, () => {
    console.log("Stopping...");
    server.close(() => store.close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 10_000).unref();
  });
