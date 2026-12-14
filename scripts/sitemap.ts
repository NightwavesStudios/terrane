/**
 * The public sitemap, built from the data the app ships.
 *
 * The sitemap is a build artefact, not a hand-kept list: this module reads the
 * same shards, catalogues and gates at build time and applies the same slug
 * rules, so a published record appears at its real URL and a withdrawn one
 * leaves. It runs in the Vite build and in the dev server, so the file cannot
 * go stale between a data refresh and a page.
 *
 * Scope: one URL per page a visitor can open without an account, for the two
 * sections the site publishes: climbing (crags, via ferrata, alpine) and
 * caving (show caves, guided caves). Climbing sections that live under a crag
 * keep their pages but are not listed: the catalogue counts a crag once, and
 * the sitemap lists the same map points.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import {
  alpineObjectiveFromItem,
  ferrataRouteFromItem,
} from "../src/lib/catalogueRows";
import { climbingSpotSlug } from "../src/lib/climbingSpots";

const ROOT = process.cwd();
const DEFAULT_ORIGIN = "https://terrane-r2d2.vercel.app";

/** The public origin used in absolute URLs. Override per deployment. */
export function siteOrigin(): string {
  return (process.env.SITE_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, "");
}

/** Fixed public routes. Private and account routes are intentionally absent. */
export const FIXED_PATHS = [
  "/",
  "/explore",
  "/places",
  "/climbing",
  "/caving",
  "/cycling",
  "/about/data",
] as const;

type RawSpot = [name: string, key: string, ...rest: unknown[]];

function numericFiles(names: string[]): string[] {
  return names
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number.parseInt(left, 10) - Number.parseInt(right, 10));
}

/** Climbing place URLs: every published row that owns a map point. */
async function climbingPaths(): Promise<string[]> {
  const directory = path.join(ROOT, "data", "climbing-spots");
  const paths: string[] = [];
  for (const name of numericFiles(await readdir(directory))) {
    const raw = await readFile(path.join(directory, name), "utf8");
    const rows = JSON.parse(raw) as RawSpot[];
    for (const row of rows) {
      const auditCode = row[10] as number;
      const mapPoint = (row[17] ?? 1) as number | null;
      if (auditCode === 0 || mapPoint === 0) continue;
      paths.push(`/places/${climbingSpotSlug(row[0], row[1])}`);
    }
  }
  return paths;
}

async function ferrataPaths(): Promise<string[]> {
  const directory = path.join(ROOT, "src", "data", "ferrata", "routes");
  const paths: string[] = [];
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".json")) continue;
    const raw = await readFile(path.join(directory, name), "utf8");
    const shard = JSON.parse(raw) as {
      items?: Record<string, Record<string, unknown>>;
    };
    for (const [slug, item] of Object.entries(shard.items ?? {})) {
      const route = ferrataRouteFromItem(slug, item);
      if (route) paths.push(`/ferrata/${route.slug}`);
    }
  }
  return paths;
}

async function alpinePaths(): Promise<string[]> {
  const directory = path.join(ROOT, "src", "data", "alpine", "objectives");
  const paths: string[] = [];
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".json")) continue;
    const raw = await readFile(path.join(directory, name), "utf8");
    const shard = JSON.parse(raw) as {
      items?: Record<string, Record<string, unknown>>;
    };
    for (const [slug, item] of Object.entries(shard.items ?? {})) {
      const objective = alpineObjectiveFromItem(slug, item);
      if (objective) paths.push(`/alpine/${objective.slug}`);
    }
  }
  return paths;
}

export interface SitemapCounts {
  fixed: number;
  climbing: number;
  ferrata: number;
  alpine: number;
  caving: number;
  biking: number;
  total: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Cave URLs: every published cave record, one page per cave. */
async function cavingPaths(): Promise<string[]> {
  const file = path.join(ROOT, "data", "caving", "caves.json");
  const catalog = JSON.parse(await readFile(file, "utf8")) as {
    caves?: { slug: string; published?: boolean }[];
  };
  return (catalog.caves ?? [])
    .filter((cave) => cave.published === true)
    .map((cave) => `/caving/${cave.slug}`);
}

/**
 * Trail URLs: every published mountain-biking trail, one page per whole trail.
 * A withheld trail has no page and stays out of the sitemap.
 */
async function bikingPaths(): Promise<string[]> {
  const file = path.join(ROOT, "data", "biking", "trails.json");
  const catalog = JSON.parse(await readFile(file, "utf8")) as {
    trails?: { slug: string }[];
  };
  return (catalog.trails ?? []).map((trail) => `/cycling/${trail.slug}`);
}

/** Every public URL, grouped so a caller can report the shape of the file. */
export async function buildSitemap(): Promise<{
  xml: string;
  counts: SitemapCounts;
}> {
  const origin = siteOrigin();
  const groups = {
    fixed: [...FIXED_PATHS] as string[],
    climbing: await climbingPaths(),
    ferrata: await ferrataPaths(),
    alpine: await alpinePaths(),
    caving: await cavingPaths(),
    biking: await bikingPaths(),
  };

  const paths = [
    ...new Set(Object.values(groups).flat()),
  ];

  const counts: SitemapCounts = {
    fixed: groups.fixed.length,
    climbing: groups.climbing.length,
    ferrata: groups.ferrata.length,
    alpine: groups.alpine.length,
    caving: groups.caving.length,
    biking: groups.biking.length,
    total: paths.length,
  };

  const urls = paths
    .map((urlPath) => `  <url><loc>${escapeXml(`${origin}${urlPath}`)}</loc></url>`)
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return { xml, counts };
}

/** robots.txt points every crawler at the generated sitemap. */
export function buildRobots(): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /moderation",
    "Disallow: /settings",
    "Disallow: /saved",
    "",
    `Sitemap: ${siteOrigin()}/sitemap.xml`,
    "",
  ].join("\n");
}

export function sitemapSummary(counts: SitemapCounts): string {
  return [
    `${counts.total} URLs`,
    `${counts.fixed} fixed routes`,
    `${counts.climbing} climbing places`,
    `${counts.ferrata} ferrata routes`,
    `${counts.alpine} alpine objectives`,
    `${counts.caving} caves`,
    `${counts.biking} mountain biking trails`,
  ].join(" · ");
}
