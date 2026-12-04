/* `npm start`: serves the built page and the API on this computer, without Vite. */
import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { createApi } from "./api.ts";
import { Store } from "./db.ts";

const root = join(import.meta.dirname, "..");
try {
  process.loadEnvFile(join(root, ".env.local"));
} catch {
  console.warn("No .env.local: reading prescriptions and receipts is switched off.");
}

const page = join(root, "dist", "index.html");
if (!existsSync(page)) {
  console.error("Build the page first: npm run build");
  process.exit(1);
}

const port = Number(process.env.PORT) || 4173;
const demo = process.env.DEMO_MODE !== "0";
const api = createApi({
  store: new Store(process.env.DATA_DIR || join(import.meta.dirname, "data")),
  reader: { key: process.env.GEMINI_API_KEY ?? "", model: process.env.GEMINI_MODEL ?? "" },
  demo,
});

createServer((req, res) =>
  api(req, res, () => {
    if (req.method !== "GET" || (req.url ?? "/").split("?")[0] !== "/") {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not found");
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "no-referrer",
    });
    createReadStream(page).pipe(res);
  }),
).listen(port, "127.0.0.1", () => console.log(`Shongeachi on http://localhost:${port}${demo ? "  (demo mode)" : ""}`));
