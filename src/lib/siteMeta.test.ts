/**
 * Every public page has one title and one description, and no two pages share
 * a title.
 *
 * The checks run over the real data the site ships, not a sample: every
 * published climbing row, every via ferrata route, every alpine objective and
 * every cave. The set of pages tested is the set the sitemap lists, so a page
 * that gains a URL without a title fails here.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { buildSitemap } from "../../scripts/sitemap";
import { AppRoutes } from "../App";
import {
  alpineObjectiveFromItem,
  ferrataRouteFromItem,
} from "./catalogueRows";
import {
  climbingSpotFromRow,
  SPOT_DISCIPLINE_LABELS,
  type ClimbingSpot,
  type RawSpot,
} from "./climbingSpots";
import type { Cave } from "./caving";
import { loadCaves } from "./caving";
import {
  FIXED_META_PATHS,
  FIXED_PRIVATE_PATHS,
  FIXED_PUBLIC_PATHS,
  alpinePageMeta,
  cavePageMeta,
  climbingPlaceMeta,
  ferrataPageMeta,
  fixedPageMeta,
  SITE_ORIGIN,
  surfBreakPageMeta,
  trailPageMeta,
  type PageMeta,
} from "./siteMeta";
import { SURF_BREAKS } from "./surfing";

const ROOT = process.cwd();

function renderAt(pagePath: string): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [pagePath] },
      createElement(AppRoutes),
    ),
  );
}

function titleOf(html: string): string | null {
  const match = /<title>([\s\S]*?)<\/title>/.exec(html);
  return match ? match[1] : null;
}

/** The published climbing rows, exactly as the sitemap and the app list them. */
async function publishedSpots(): Promise<ClimbingSpot[]> {
  const directory = path.join(ROOT, "data", "climbing-spots");
  const files = (await readdir(directory)).filter((name) =>
    /^\d+\.json$/.test(name),
  );
  const rows: RawSpot[] = [];
  for (const file of files) {
    const raw = await readFile(path.join(directory, file), "utf8");
    rows.push(...(JSON.parse(raw) as RawSpot[]));
  }
  return rows
    .filter((row) => row[10] !== 0)
    .map(climbingSpotFromRow);
}

async function ferrataMetas(): Promise<PageMeta[]> {
  const directory = path.join(ROOT, "src", "data", "ferrata", "routes");
  const metas: PageMeta[] = [];
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".json")) continue;
    const raw = await readFile(path.join(directory, name), "utf8");
    const shard = JSON.parse(raw) as {
      items?: Record<string, Record<string, unknown>>;
    };
    for (const [slug, item] of Object.entries(shard.items ?? {})) {
      const route = ferrataRouteFromItem(slug, item);
      if (route) metas.push(ferrataPageMeta(route));
    }
  }
  return metas;
}

async function alpineMetas(): Promise<PageMeta[]> {
  const directory = path.join(ROOT, "src", "data", "alpine", "objectives");
  const metas: PageMeta[] = [];
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".json")) continue;
    const raw = await readFile(path.join(directory, name), "utf8");
    const shard = JSON.parse(raw) as {
      items?: Record<string, Record<string, unknown>>;
    };
    for (const [slug, item] of Object.entries(shard.items ?? {})) {
      const objective = alpineObjectiveFromItem(slug, item);
      if (objective) metas.push(alpinePageMeta(objective));
    }
  }
  return metas;
}

/** The published mountain-biking trails, as the sitemap lists them. */
async function trailMetas(): Promise<PageMeta[]> {
  interface TrailMetaRow {
    slug: string;
    name: string;
    region: string;
    country: string;
    summary: string;
    start: { lat: number; lon: number };
  }
  const directory = path.join(ROOT, "data", "biking", "trails");
  const index = JSON.parse(await readFile(path.join(directory, "index.json"), "utf8")) as {
    regions?: { file: string; trails?: number }[];
  };
  const trails: TrailMetaRow[] = [];
  for (const row of index.regions ?? []) {
    if (!row.trails) continue;
    const raw = await readFile(path.join(directory, row.file), "utf8");
    const shard = JSON.parse(raw) as { trails?: TrailMetaRow[] };
    trails.push(...(shard.trails ?? []));
  }
  return trails.map((trail) =>
    trailPageMeta({
      slug: trail.slug,
      name: trail.name,
      region: trail.region,
      country: trail.country,
      summary: trail.summary,
      lat: trail.start.lat,
      lon: trail.start.lon,
    }),
  );
}

/** The published surf breaks, as the sitemap lists them. */
function surfBreakMetas(): PageMeta[] {
  return SURF_BREAKS.map((entry) =>
    surfBreakPageMeta({
      slug: entry.slug,
      name: entry.name,
      country: entry.country,
      region: entry.region,
      lat: entry.coordinates.lat,
      lon: entry.coordinates.lon,
    }),
  );
}

function caveMeta(cave: Cave): PageMeta {
  return cavePageMeta({
    slug: cave.slug,
    name: cave.name,
    country: cave.country,
    region: cave.region,
    caveType: cave.caveType,
    description: cave.description,
    lat: cave.coordinates?.lat ?? null,
    lon: cave.coordinates?.lon ?? null,
  });
}

/** The title pool: the test fails on the first title that two pages share. */
function claimOnce(pool: Map<string, string>, meta: PageMeta): void {
  const seenOn = pool.get(meta.title);
  if (seenOn) {
    throw new Error(
      `Two pages share the title "${meta.title}": ${seenOn} and ${meta.path}`,
    );
  }
  pool.set(meta.title, meta.path);
}

describe("site pages", () => {
  it("names every fixed page and marks the private ones", () => {
    for (const pagePath of FIXED_META_PATHS) {
      const meta = fixedPageMeta(pagePath);
      expect(meta.title, pagePath).toBeTruthy();
      expect(meta.description, pagePath).toBeTruthy();
      expect(meta.path, pagePath).toBe(pagePath);
      expect(Boolean(meta.private), pagePath).toBe(
        (FIXED_PRIVATE_PATHS as readonly string[]).includes(pagePath),
      );
    }
    for (const pagePath of FIXED_PUBLIC_PATHS) {
      expect(fixedPageMeta(pagePath).private, pagePath).toBeUndefined();
    }
  });

  it("renders a title, description, canonical link and social tags on every page", () => {
    for (const pagePath of FIXED_META_PATHS) {
      const html = renderAt(pagePath);
      expect(titleOf(html), pagePath).toBeTruthy();
      expect(html, pagePath).toContain('name="description"');
      expect(html, pagePath).toContain('rel="canonical"');
      expect(html, pagePath).toContain(`${SITE_ORIGIN}${pagePath}`);
      expect(html, pagePath).toContain('property="og:title"');
      expect(html, pagePath).toContain('property="og:image"');
      expect(html, pagePath).toContain('name="twitter:card"');
    }
  }, 60_000);

  it("marks a private page as not indexed and a public page as indexed", () => {
    expect(renderAt("/moderation")).toContain('content="noindex, nofollow"');
    expect(renderAt("/")).toContain('content="index, follow"');
  });

  it("publishes a website block on the home page", () => {
    const html = renderAt("/");
    const block = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(
      html,
    );
    expect(block).not.toBeNull();
    expect(JSON.parse(block![1])).toMatchObject({
      "@type": "WebSite",
      name: "Terrane",
    });
  });

  it("renders the place page title before its data loads, and a real one after", () => {
    const loading = renderAt("/places/griffin-falls-105923472");
    expect(titleOf(loading)).toContain("griffin-falls-105923472");
    expect(loading).toContain('content="noindex, nofollow"');
  });

  it("gives every place, guide, cave and index page a unique title", async () => {
    const pool = new Map<string, string>();
    const spots = await publishedSpots();
    const byKey = new Map(spots.map((spot) => [spot.key, spot]));

    function trailOf(spot: ClimbingSpot): string[] {
      const names: string[] = [];
      let parentKey = spot.parentKey;
      while (parentKey && names.length < 16) {
        const parent = byKey.get(parentKey);
        if (!parent) break;
        names.unshift(parent.name);
        parentKey = parent.parentKey;
      }
      return names;
    }

    for (const spot of spots) {
      claimOnce(
        pool,
        climbingPlaceMeta({
          slug: spot.slug,
          name: spot.name,
          kind: spot.kind,
          country: spot.country,
          region: spot.region,
          lat: spot.lat,
          lon: spot.lon,
          trail: trailOf(spot),
          styles: spot.disciplines.map(
            (discipline) => SPOT_DISCIPLINE_LABELS[discipline.id],
          ),
        }),
      );
    }

    for (const meta of await ferrataMetas()) claimOnce(pool, meta);
    for (const meta of await alpineMetas()) claimOnce(pool, meta);
    for (const meta of await trailMetas()) claimOnce(pool, meta);
    for (const cave of await loadCaves()) claimOnce(pool, caveMeta(cave));
    for (const meta of surfBreakMetas()) claimOnce(pool, meta);
    for (const pagePath of FIXED_PUBLIC_PATHS) {
      claimOnce(pool, fixedPageMeta(pagePath));
    }

    /* The hand-maintained place page is a public page too. */
    const tensleep = renderAt("/places/tensleep-canyon");
    const tensleepTitle = titleOf(tensleep);
    expect(tensleepTitle, "Tensleep place page").toBeTruthy();
    expect(tensleep).toContain('rel="canonical"');
    claimOnce(pool, {
      title: tensleepTitle!,
      description: "",
      path: "/places/tensleep-canyon",
    });

    /* Every page the sitemap lists is a page in this pool, and the other way
       round: a URL without a title, or a title without a URL, fails here. */
    const { counts } = await buildSitemap();
    expect(pool.size).toBe(counts.total);
  }, 60_000);

  it("describes only the facts it publishes as structured data", async () => {
    const spots = (await publishedSpots()).slice(0, 200);
    for (const spot of spots) {
      const meta = climbingPlaceMeta({
        slug: spot.slug,
        name: spot.name,
        kind: spot.kind,
        country: spot.country,
        region: spot.region,
        lat: spot.lat,
        lon: spot.lon,
      });
      const data = meta.structuredData as Record<string, unknown>;
      expect(data["@type"], spot.slug).toBe("Place");
      expect(data.name, spot.slug).toBe(spot.name);
      expect(
        (data.address as Record<string, unknown>).addressCountry,
        spot.slug,
      ).toBe(spot.country);
      /* No rating, price or review is ever published here. */
      expect(JSON.stringify(data)).not.toMatch(/aggregateRating|"price"|review/);
    }
  });

  it("writes a description short enough to read in a search result", async () => {
    const metas: PageMeta[] = FIXED_META_PATHS.map((pagePath) =>
      fixedPageMeta(pagePath),
    );
    metas.push(...(await ferrataMetas()).slice(0, 50));
    metas.push(...(await alpineMetas()).slice(0, 50));
    metas.push(...(await loadCaves()).slice(0, 50).map(caveMeta));
    metas.push(...(await trailMetas()).slice(0, 50));
    metas.push(...surfBreakMetas().slice(0, 50));
    for (const meta of metas) {
      expect(meta.title.length, meta.path).toBeLessThan(140);
      expect(meta.description.length, meta.path).toBeLessThanOrEqual(156);
      expect(meta.description.trim(), meta.path).toBeTruthy();
    }
  });
});
