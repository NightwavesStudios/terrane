import { getRequestListener } from "@hono/node-server";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { createApp } from "./src/server/app";
import { MemoryRepository } from "./src/server/memory-repository";

const appOrigin = process.env.APP_ORIGIN ?? "http://localhost:3001";
const api = createApp({
  repo: new MemoryRepository(),
  // Local Vite development has no D1 binding. Use the deployed Site preview
  // for passkey account flows; this server exists for API and UI smoke tests.
  auth: null,
  appOrigin,
  moderatorEmails: process.env.TERRANE_MODERATOR_EMAILS ?? "",
});
const apiListener = getRequestListener(api.fetch);
const SPOT_DIR = path.resolve("data/climbing-spots");

/**
 * The spot catalogue is 7 MB of text but 2 MB gzipped. Keep the diffable text
 * in the repository and serve compressed shards in development and production.
 */
function climbingSpotData(): Plugin {
  return {
    name: "terrane-climbing-spots",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const match = /^\/data\/climbing-spots\/(\d+)\.json\.gz(?:\?.*)?$/.exec(
          request.url ?? "",
        );
        if (!match) {
          next();
          return;
        }
        readFile(path.join(SPOT_DIR, `${match[1]}.json`))
          .then((raw) => {
            response.statusCode = 200;
            response.setHeader("content-type", "application/gzip");
            response.setHeader("cache-control", "no-cache");
            response.end(gzipSync(raw));
          })
          .catch(() => {
            response.statusCode = 404;
            response.end("Not found");
          });
      });
    },
    async generateBundle() {
      for (const file of await readdir(SPOT_DIR)) {
        if (!/^\d+\.json$/.test(file)) continue;
        const raw = await readFile(path.join(SPOT_DIR, file));
        this.emitFile({
          type: "asset",
          fileName: `data/climbing-spots/${file}.gz`,
          source: gzipSync(raw, { level: 9 }),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    climbingSpotData(),
    {
      name: "terrane-api",
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          if ((request.url ?? "").startsWith("/api/")) {
            apiListener(request, response);
            return;
          }
          next();
        });
      },
    },
  ],
});
