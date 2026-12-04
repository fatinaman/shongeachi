/* Mounts the API inside Vite's dev and preview servers. */
import type { Connect, Plugin } from "vite";
import { createApi, type ApiOptions } from "./api.ts";
import { postgres, Store } from "./db.ts";

export function backend({ databaseUrl, secret, ...options }: { databaseUrl: string; secret?: string } & Omit<ApiOptions, "store">): Plugin {
  let api: Promise<ReturnType<typeof createApi>> | undefined;
  const get = () => {
    if (!databaseUrl) throw new Error("Set DATABASE_URL in prototype/.env.local (see .env.example).");
    api ??= Store.open(postgres(databaseUrl), { secret, sample: options.demo }).then((store) => createApi({ ...options, store }));
    // A failed start is tried again on the next request.
    api.catch(() => (api = undefined));
    return api;
  };
  const use: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url?.startsWith("/api/")) return next();
    Promise.resolve()
      .then(get)
      .then((handle) => handle(req, res, next))
      .catch((error: Error) => {
        console.error("[api]", error.message);
        res.writeHead(500, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "The server could not reach the database." }));
      });
  };
  return {
    name: "shongeachi-backend",
    configureServer(server) {
      server.middlewares.use(use);
    },
    configurePreviewServer(server) {
      server.middlewares.use(use);
    },
  };
}
