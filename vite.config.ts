import { getRequestListener } from "@hono/node-server";
import { readFileSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { createApp } from "./src/server/app";
import { MemoryRepository } from "./src/server/memory-repository";
import { buildRobots, buildSitemap } from "./scripts/sitemap";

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
const CATALOGUE_DIRS = [
  { route: "climbing-spots", directory: path.resolve("data/climbing-spots") },
  { route: "caves", directory: path.resolve("data/caves") },
];
const DOABILITY_GATE = JSON.parse(
  readFileSync(path.resolve("public/data/verification.json"), "utf8"),
);
const VERIFIED_KEYS: Record<string, Set<string>> = {
  "climbing-spots": new Set(
    (DOABILITY_GATE.verified?.climbing ?? []).map((key: string) => String(key)),
  ),
  caves: new Set(
    (DOABILITY_GATE.verified?.cave ?? []).map((key: string) => String(key)),
  ),
};

/**
 * A catalogue shard is shipped only for records with a positive doability
 * verdict. This is the server/build half of the gate; the client loaders check
 * the same manifest again so a stale shard cannot bypass it.
 *
 * A climbing row ships when the audit published it. A row without a live
 * access verdict keeps its own source page and is shipped labelled "OSM only";
 * it never claims a verdict it did not pass. The client loader applies the same
 * rule, so a row cannot be hidden by the build but listed by the app.
 */
function gatedCatalogueRows(route: string, rows: unknown[][]): unknown[][] {
  const verified = VERIFIED_KEYS[route];
  if (!verified) return [];
  if (route === "climbing-spots") {
    return rows.filter((row) => row[10] !== 0);
  }
  return rows.filter((row) => verified.has(String(row[19])));
}

/**
 * The catalogues are text in the repository and compressed shards in the app.
 * The spot index is 9 MB of text with its discipline totals; the cave layer
 * adds 13 MB of text and is loaded only when its tab, layer or search is used. Keep
 * the diffable text in git and serve compressed shards in development and
 * production.
 */
function gzippedCatalogues(): Plugin {
  return {
    name: "terrane-gzipped-catalogues",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const match = /^\/data\/([a-z-]+)\/(\d+)\.json\.gz(?:\?.*)?$/.exec(
          request.url ?? "",
        );
        if (!match) {
          next();
          return;
        }
        const catalogue = CATALOGUE_DIRS.find(
          (entry) => entry.route === match[1],
        );
        if (!catalogue) {
          next();
          return;
        }
        readFile(path.join(catalogue.directory, `${match[2]}.json`))
          .then((raw) => {
            const rows = JSON.parse(raw.toString("utf8"));
            const gated = gatedCatalogueRows(catalogue.route, rows);
            response.statusCode = 200;
            response.setHeader("content-type", "application/gzip");
            response.setHeader("cache-control", "no-cache");
            response.end(gzipSync(JSON.stringify(gated)));
          })
          .catch(() => {
            response.statusCode = 404;
            response.end("Not found");
          });
      });
    },
    async generateBundle() {
      for (const catalogue of CATALOGUE_DIRS) {
        for (const file of await readdir(catalogue.directory)) {
          if (!/^\d+\.json$/.test(file)) continue;
          const raw = await readFile(path.join(catalogue.directory, file));
          const rows = JSON.parse(raw.toString("utf8"));
          const gated = gatedCatalogueRows(catalogue.route, rows);
          this.emitFile({
            type: "asset",
            fileName: `data/${catalogue.route}/${file}.gz`,
            source: gzipSync(JSON.stringify(gated), { level: 9 }),
          });
        }
      }
    },
  };
}

let siteFiles: Promise<{ sitemap: string; robots: string }> | null = null;

function sitemapFiles(): Promise<{ sitemap: string; robots: string }> {
  if (!siteFiles) {
    siteFiles = buildSitemap().then(({ xml, counts }) => {
      console.log(`sitemap.xml: ${counts.total} URLs`);
      return { sitemap: xml, robots: buildRobots() };
    });
    siteFiles.catch(() => {
      siteFiles = null;
    });
  }
  return siteFiles;
}

/**
 * robots.txt and sitemap.xml are generated from the shipped data, in the build
 * and in the dev server. A rewrite cannot answer them with the app HTML, and a
 * refreshed catalogue cannot leave them behind.
 */
function siteFilesPlugin(): Plugin {
  return {
    name: "terrane-site-files",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? "").split("?")[0];
        if (url !== "/sitemap.xml" && url !== "/robots.txt") {
          next();
          return;
        }
        sitemapFiles()
          .then((files) => {
            response.statusCode = 200;
            response.setHeader(
              "content-type",
              url === "/robots.txt"
                ? "text/plain; charset=utf-8"
                : "application/xml; charset=utf-8",
            );
            response.setHeader("cache-control", "no-cache");
            response.end(url === "/robots.txt" ? files.robots : files.sitemap);
          })
          .catch(next);
      });
    },
    async generateBundle() {
      const files = await sitemapFiles();
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: files.sitemap });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: files.robots });
    },
  };
}

export default defineConfig({
  build: {
    /* MapLibre is a lazy 1 MB chunk (292 kB gzip) requested only after the
       initial route paints; the main bundle is ~1.3 MB because it carries the
       verification manifest. Both are under this ceiling. */
    chunkSizeWarningLimit: 1_400,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/maplibre-gl")) return "maplibre";
          if (id.includes("/src/data/worldSummits")) return "world-summits";
          return undefined;
        },
      },
    },
  },
  plugins: [
    react(),
    gzippedCatalogues(),
    siteFilesPlugin(),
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
