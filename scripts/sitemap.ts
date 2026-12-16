/**
 * The public sitemap, built from the data the app ships.
 *
 * The sitemap is a build artefact, not a hand-kept list: this module reads the
 * same shards, catalogues and gates at build time and applies the same slug
 * rules, so a published record appears at its real URL and a withdrawn one
 * leaves. It runs in the Vite build and in the dev server, so the file cannot
 * go stale between a data refresh and a page.
 *
 * Shape: one index and four child files, because the site publishes more than
 * 50,000 pages and a single sitemap may hold at most 50,000 URLs.
 *
 *   sitemap-places.xml    a climbing place with its own map point
 *   sitemap-sections.xml  a crag's own areas and sections, which keep a page
 *   sitemap-guides.xml    via ferrata routes and alpine objectives
 *   sitemap-pages.xml     mountain-biking trails, cave and surf-break pages,
 *                         curated place pages and index pages
 *
 * Only public pages are listed. Account, moderation, saved-list and error pages
 * are absent, and robots.txt disallows them.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import {
  alpineObjectiveFromItem,
  ferrataRouteFromItem,
} from "../src/lib/catalogueRows";
import { PLACES } from "../src/data/places";
import { climbingSpotSlug } from "../src/lib/climbingSpots";
import { FIXED_PUBLIC_PATHS, SITE_ORIGIN } from "../src/lib/siteMeta";

const ROOT = process.cwd();

/** The public origin used in absolute URLs. Override per deployment. */
export function siteOrigin(): string {
  return (process.env.SITE_ORIGIN || SITE_ORIGIN).replace(/\/+$/, "");
}

/** The build date. A sitemap `lastmod` is the day the file was written. */
export function buildDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** One child sitemap. */
export interface SitemapFile {
  fileName: string;
  xml: string;
  count: number;
}

export type RawSpot = [name: string, key: string, ...rest: unknown[]];

function numericFiles(names: string[]): string[] {
  return names
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number.parseInt(left, 10) - Number.parseInt(right, 10));
}

type ClimbingPaths = { places: string[]; sections: string[] };

/**
 * Climbing URLs: one per published row, in two groups. A row with a map point
 * is a place; a row without one is a section under a crag and keeps its page.
 * A blocked row (audit code 0) is not published and is not listed.
 */
async function climbingPaths(): Promise<ClimbingPaths> {
  const directory = path.join(ROOT, "data", "climbing-spots");
  const places: string[] = [];
  const sections: string[] = [];
  for (const name of numericFiles(await readdir(directory))) {
    const raw = await readFile(path.join(directory, name), "utf8");
    const rows = JSON.parse(raw) as RawSpot[];
    for (const row of rows) {
      const auditCode = row[10] as number;
      if (auditCode === 0) continue;
      const mapPoint = (row[17] ?? 1) as number | null;
      const urlPath = `/places/${climbingSpotSlug(row[0], row[1])}`;
      if (mapPoint === 0) sections.push(urlPath);
      else places.push(urlPath);
    }
  }
  return { places, sections };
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

/** Surf break URLs: every published break record, one page per break. */
async function surfingPaths(): Promise<string[]> {
  const file = path.join(ROOT, "data", "surfing", "breaks.json");
  const catalog = JSON.parse(await readFile(file, "utf8")) as {
    breaks?: { slug: string; published?: boolean }[];
  };
  return (catalog.breaks ?? [])
    .filter((entry) => entry.published === true)
    .map((entry) => `/water/surfing/${entry.slug}`);
}

/**
 * Trail URLs: every published mountain-biking trail, one page per whole trail.
 * A withheld trail has no page and stays out of the sitemap.
 */
async function bikingPaths(): Promise<string[]> {
  const directory = path.join(ROOT, "data", "biking", "trails");
  const index = JSON.parse(await readFile(path.join(directory, "index.json"), "utf8")) as {
    regions?: { file: string; trails?: number }[];
  };
  const trails: { slug: string; name?: string; accessKind?: string }[] = [];
  for (const row of index.regions ?? []) {
    if (!row.trails) continue;
    const shard = JSON.parse(await readFile(path.join(directory, row.file), "utf8")) as {
      trails?: { slug: string; name?: string; accessKind?: string }[];
    };
    trails.push(...(shard.trails ?? []));
  }
  trails.sort(
    (left, right) =>
      Number(right.accessKind === "official") -
        Number(left.accessKind === "official") ||
      String(left.name ?? "").localeCompare(String(right.name ?? "")),
  );
  return trails.map((trail) => `/cycling/${trail.slug}`);
}

export interface SitemapCounts {
  places: number;
  sections: number;
  guides: number;
  pages: number;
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

/** One sitemap may hold at most 50,000 URLs. */
const URL_LIMIT = 50_000;

function urlsetXml(origin: string, lastmod: string, paths: readonly string[]): string {
  const urls = paths
    .map(
      (urlPath) =>
        `  <url><loc>${escapeXml(`${origin}${urlPath}`)}</loc><lastmod>${lastmod}</lastmod></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * Every public URL, split into child sitemaps behind one index. The counts are
 * the number of URLs in each file, so a caller can report the shape.
 */
export async function buildSitemap(): Promise<{
  index: SitemapFile;
  children: SitemapFile[];
  counts: SitemapCounts;
}> {
  const origin = siteOrigin();
  const lastmod = buildDate();
  const climbing = await climbingPaths();
  const groups: Record<"places" | "sections" | "guides" | "pages", string[]> = {
    places: [...climbing.places],
    sections: climbing.sections,
    guides: [...(await ferrataPaths()), ...(await alpinePaths())],
    pages: [
      ...FIXED_PUBLIC_PATHS,
      /* The hand-maintained place pages are public pages too. */
      ...PLACES.map((place) => `/places/${place.slug}`),
      ...(await cavingPaths()),
      ...(await surfingPaths()),
      ...(await bikingPaths()),
    ],
  };

  const uniqueGroups = {
    places: [...new Set(groups.places)],
    sections: [...new Set(groups.sections)],
    guides: [...new Set(groups.guides)],
    pages: [...new Set(groups.pages)],
  };

  const specs: [string, string[]][] = [
    ["sitemap-places.xml", uniqueGroups.places],
    ["sitemap-sections.xml", uniqueGroups.sections],
    ["sitemap-guides.xml", uniqueGroups.guides],
  ];
  for (let offset = 0; offset < uniqueGroups.pages.length; offset += URL_LIMIT) {
    const index = offset / URL_LIMIT;
    const fileName = index === 0 ? "sitemap-pages.xml" : `sitemap-pages-${index + 1}.xml`;
    specs.push([fileName, uniqueGroups.pages.slice(offset, offset + URL_LIMIT)]);
  }

  const children: SitemapFile[] = specs.map(([fileName, paths]) => {
    if (paths.length > URL_LIMIT) {
      throw new Error(
        `${fileName} holds ${paths.length} URLs; one sitemap may hold ${URL_LIMIT}. Split it further.`,
      );
    }
    return { fileName, xml: urlsetXml(origin, lastmod, paths), count: paths.length };
  });

  const counts: SitemapCounts = {
    places: uniqueGroups.places.length,
    sections: uniqueGroups.sections.length,
    guides: uniqueGroups.guides.length,
    pages: uniqueGroups.pages.length,
    total: children.reduce((total, child) => total + child.count, 0),
  };

  const entries = children
    .map(
      (child) =>
        `  <sitemap><loc>${escapeXml(`${origin}/${child.fileName}`)}</loc><lastmod>${lastmod}</lastmod></sitemap>`,
    )
    .join("\n");
  const index: SitemapFile = {
    fileName: "sitemap.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>\n`,
    count: children.length,
  };

  return { index, children, counts };
}

/** robots.txt points every crawler at the sitemap index. */
export function buildRobots(): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /moderation",
    "Disallow: /settings",
    "Disallow: /saved",
    "Disallow: /collections",
    "Disallow: /signin",
    "",
    `Sitemap: ${siteOrigin()}/sitemap.xml`,
    "",
  ].join("\n");
}

export function sitemapSummary(counts: SitemapCounts): string {
  return [
    `${counts.total} URLs`,
    `${counts.places} climbing places`,
    `${counts.sections} areas and sections`,
    `${counts.guides} ferrata routes and alpine objectives`,
    `${counts.pages} biking trails, caves, surf breaks, curated places and index pages`,
  ].join(" · ");
}
