/* Mounts the API inside Vite's dev and preview servers. */
import type { Plugin } from "vite";
import { createApi, type ApiOptions } from "./api.ts";
import { Store } from "./db.ts";

export function backend({ dataDir, ...options }: { dataDir: string } & Omit<ApiOptions, "store">): Plugin {
  let api: ReturnType<typeof createApi> | undefined;
  const get = () => (api ??= createApi({ ...options, store: new Store(dataDir) }));
  return {
    name: "shongeachi-backend",
    configureServer(server) {
      server.middlewares.use((req, res, next) => get()(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => get()(req, res, next));
    },
  };
}
