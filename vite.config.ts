import { getRequestListener } from "@hono/node-server";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { createApp } from "./src/server/app";
import { MemoryRepository } from "./src/server/memory-repository";
import { buildMapCells, type MapCellArtifacts } from "./scripts/map-cells";
import {
  buildRobots,
  buildSitemap,
  sitemapSummary,
} from "./scripts/sitemap";
import { prerenderSite } from "./scripts/prerender";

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
];
const DOABILITY_GATE = JSON.parse(
  readFileSync(path.resolve("public/data/verification.json"), "utf8"),
);
const VERIFIED_KEYS: Record<string, Set<string>> = {
  "climbing-spots": new Set(
    (DOABILITY_GATE.verified?.climbing ?? []).map((key: string) => String(key)),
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
  if (!VERIFIED_KEYS[route]) return [];
  return rows.filter((row) => row[10] !== 0);
}

let mapCellBuild: Promise<MapCellArtifacts> | null = null;

/** The index and its cells, built once per process and reused by both servers. */
function mapCellArtifacts(): Promise<MapCellArtifacts> {
  if (!mapCellBuild) {
    mapCellBuild = buildMapCells().then((artifacts) => {
      console.log(
        `map cells: ${artifacts.totals.cells} files, ` +
          `${artifacts.totals.points} points, ` +
          `index ${artifacts.totals.indexBytes} B`,
      );
      return artifacts;
    });
    mapCellBuild.catch(() => {
      mapCellBuild = null;
    });
  }
  return mapCellBuild;
}

/**
 * The globe's spatial index and its per-cell files, built from the same gated
 * rows the app draws. They are served in development and emitted as files in
 * the build, so the map never reads the whole catalogue to draw a point.
 */
function mapCellFiles(): Plugin {
  return {
    name: "terrane-map-cells",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? "").split("?")[0];
        const match = /^\/data\/map-cells\/(index|s?-?\d+-\d+)\.json$/.exec(url);
        if (!match) {
          next();
          return;
        }
        mapCellArtifacts()
          .then((artifacts) => {
            const body =
              match[1] === "index"
                ? artifacts.index
                : artifacts.cells.find(
                    (cell) => cell.name === `${match[1]}.json`,
                  )?.json;
            if (body === undefined) {
              response.statusCode = 404;
              response.end("Not found");
              return;
            }
            response.statusCode = 200;
            response.setHeader("content-type", "application/json; charset=utf-8");
            response.setHeader("cache-control", "no-cache");
            response.end(body);
          })
          .catch(next);
      });
    },
    async generateBundle() {
      const artifacts = await mapCellArtifacts();
      this.emitFile({
        type: "asset",
        fileName: "data/map-cells/index.json",
        source: artifacts.index,
      });
      for (const cell of artifacts.cells) {
        this.emitFile({
          type: "asset",
          fileName: `data/map-cells/${cell.name}`,
          source: cell.json,
        });
      }
    },
  };
}

/**
 * The catalogues are text in the repository and compressed shards in the app.
 * The spot index is 9 MB of text with its discipline totals. Keep the
 * diffable text in git and serve compressed shards in development and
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

interface SiteFiles {
  sitemaps: { fileName: string; xml: string }[];
  robots: string;
}

let siteFiles: Promise<SiteFiles> | null = null;

function sitemapFiles(): Promise<SiteFiles> {
  if (!siteFiles) {
    siteFiles = buildSitemap().then(({ index, children, counts }) => {
      console.log(`sitemap.xml: ${sitemapSummary(counts)}`);
      return {
        sitemaps: [index, ...children].map(({ fileName, xml }) => ({ fileName, xml })),
        robots: buildRobots(),
      };
    });
    siteFiles.catch(() => {
      siteFiles = null;
    });
  }
  return siteFiles;
}

/** The sitemap index, its child sitemaps and robots.txt, by URL path. */
const SITE_FILE_PATHS = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/sitemap-places.xml",
  "/sitemap-sections.xml",
  "/sitemap-guides.xml",
  "/sitemap-pages.xml",
]);

/**
 * robots.txt and the sitemap files are generated from the shipped data, in the
 * build and in the dev server. A rewrite cannot answer them with the app HTML,
 * and a refreshed catalogue cannot leave them behind.
 */
function siteFilesPlugin(): Plugin {
  return {
    name: "terrane-site-files",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? "").split("?")[0];
        const isSitemapPageChunk = /^\/sitemap-pages-\d+\.xml$/.test(url);
        if (!SITE_FILE_PATHS.has(url) && !isSitemapPageChunk) {
          next();
          return;
        }
        sitemapFiles()
          .then((files) => {
            const sitemap = files.sitemaps.find(
              (file) => `/${file.fileName}` === url,
            );
            if (url !== "/robots.txt" && !sitemap) {
              response.statusCode = 404;
              response.end("Not found");
              return;
            }
            response.statusCode = 200;
            response.setHeader(
              "content-type",
              url === "/robots.txt"
                ? "text/plain; charset=utf-8"
                : "application/xml; charset=utf-8",
            );
            response.setHeader("cache-control", "no-cache");
            response.end(
              url === "/robots.txt" ? files.robots : sitemap?.xml ?? "",
            );
          })
          .catch(next);
      });
    },
    async generateBundle() {
      const files = await sitemapFiles();
      for (const sitemap of files.sitemaps) {
        this.emitFile({
          type: "asset",
          fileName: sitemap.fileName,
          source: sitemap.xml,
        });
      }
      this.emitFile({ type: "asset", fileName: "robots.txt", source: files.robots });
    },
  };
}

/**
 * The biking catalogue is too large for Vite's test module transform: 349
 * region trail files plus their geometry files are about 160 MB of JSON, and
 * holding the transformed modules for all of them pushes a test worker past
 * the machine's memory. Test mode loads the same JSON files at runtime
 * instead; development and the build keep the normal JSON pipeline, including
 * named exports for the other catalogues.
 */
/**
 * The biking geometry files are about 190 MB of JSON and only one region is
 * needed when a trail page opens. Keep them out of the JS bundle: the build
 * emits the files under dist/data/biking/geometry and the trail page fetches
 * its region shard. Tests keep the normal JSON loader so trailLine() stays
 * synchronous there.
 */
function bikingGeometryAssets(): Plugin {
  const geometryDir = path.resolve("data/biking/geometry");
  const geometryPrefix = geometryDir + path.sep;
  const virtualPrefix = "\0virtual:biking-geometry-empty/";
  return {
    name: "terrane-biking-geometry-assets",
    enforce: "pre",
    apply(_config, { mode }) {
      return mode !== "test";
    },
    resolveId(source, importer) {
      if (!importer) return null;
      const resolved = path.resolve(path.dirname(importer), source);
      if (!resolved.startsWith(geometryPrefix) || !resolved.endsWith(".json")) {
        return null;
      }
      return virtualPrefix + path.basename(resolved) + ".js";
    },
    load(id) {
      if (!id.startsWith(virtualPrefix)) return undefined;
      return "export default { regionId: \"\", lines: {} };";
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? "").split("?")[0];
        const match = /^\/data\/biking\/geometry\/([a-z0-9-]+\.json)$/.exec(url);
        if (!match) {
          next();
          return;
        }
        const file = path.join(geometryDir, match[1]);
        if (!existsSync(file)) {
          response.statusCode = 404;
          response.end("Not found");
          return;
        }
        response.statusCode = 200;
        response.setHeader("content-type", "application/json; charset=utf-8");
        response.setHeader("cache-control", "no-cache");
        response.end(readFileSync(file));
      });
    },
    writeBundle() {
      const outDir = path.resolve("dist/data/biking/geometry");
      mkdirSync(outDir, { recursive: true });
      for (const file of readdirSync(geometryDir)) {
        if (file.endsWith(".json")) {
          copyFileSync(path.join(geometryDir, file), path.join(outDir, file));
        }
      }
    },
  };
}

function testBikingTrailsLoader(): Plugin {
  const dataDir = path.resolve("data/biking");
  const trailsDir = path.join(dataDir, "trails") + path.sep;
  const geometryDir = path.join(dataDir, "geometry") + path.sep;
  const virtualPrefix = "\0virtual:biking-data/";
  return {
    name: "terrane-test-biking-trails",
    enforce: "pre",
    apply(_config, { mode }) {
      return mode === "test";
    },
    resolveId(source, importer) {
      const resolved = importer
        ? path.resolve(path.dirname(importer), source)
        : path.resolve(source);
      if (!resolved.endsWith(".json")) return null;
      if (!resolved.startsWith(trailsDir) && !resolved.startsWith(geometryDir)) {
        return null;
      }
      return virtualPrefix + path.relative(dataDir, resolved) + ".js";
    },
    load(id) {
      if (!id.startsWith(virtualPrefix)) return undefined;
      const relative = id.slice(virtualPrefix.length).replace(/\.js$/, "");
      const file = path.join(dataDir, relative);
      return `import { readFileSync } from "node:fs";\nexport default JSON.parse(readFileSync(${JSON.stringify(file)}, "utf8"));\n`;
    },
  };
}

export default defineConfig({
  test: {
    /* The biking slug test scans 36,865 trails with loadTrail() and takes
       about 20 seconds in the full run; the default 5 second limit is too
       short for it. */
    testTimeout: 60_000,
  },
  build: {
    /* MapLibre is a lazy 1 MB chunk (292 kB gzip) requested only after the
       initial route paints; the main bundle is ~1.3 MB because it carries the
       verification manifest. Both are under this ceiling. */
    chunkSizeWarningLimit: 1_400,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/maplibre-gl")) return "maplibre";
          return undefined;
        },
      },
    },
  },
  plugins: [
    bikingGeometryAssets(),
    testBikingTrailsLoader(),
    react(),
    gzippedCatalogues(),
    mapCellFiles(),
    siteFilesPlugin(),
    {
      /* The fixed public pages become real HTML files, so a crawler that does
         not run JavaScript reads that page's own title instead of the shell
         fallback. Each file is written from the shell Vite emitted, so a
         change to index.html reaches every page. */
      name: "terrane-prerendered-pages",
      apply: "build",
      async closeBundle() {
        const written = await prerenderSite(path.resolve("dist"));
        console.log(`prerendered pages: ${written.join(", ")}`);
      },
    },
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
