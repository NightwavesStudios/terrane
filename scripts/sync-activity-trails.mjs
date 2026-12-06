/**
 * Collect real trail geometry for published activity places.
 *
 * The four Adventure Projects sites (Hiking, MTB, Trail Run, Powder) closed
 * their public data API in 2020 and their terms of use prohibit crawlers and
 * substantial downloads. They are used here only as outbound planning links.
 * The geometry on this page is OpenStreetMap data under ODbL, fetched from the
 * OSM API and cached per element so a rerun is cheap.
 *
 * Coverage is deliberately capped per discipline. The output records exactly
 * how many published places have a line and how many are still points; the
 * weekly refresh can raise a cap without changing the schema.
 *
 * Usage:
 *   node scripts/sync-activity-trails.mjs
 *   TRAIL_LIMIT_MTB=500 TRAIL_LIMIT_TRAIL_RUNNING=500 node scripts/sync-activity-trails.mjs
 *   node scripts/sync-activity-trails.mjs --only=at
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  bboxOfLines,
  lineLengthKm,
  simplifyLine,
  statesFromTrailDescription,
  stitchLines,
  trailDifficulty,
} from "./lib/trail-geometry.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PLACES_FILE = path.join(ROOT, "data/activity-osm-places.json");
const OUT_FILE = path.join(ROOT, "public/data/activity/trails.json");
const REPORT_FILE = path.join(ROOT, "data/activity-trails-report.json");
const META_FILE = path.join(ROOT, "data/activity-trails-meta.json");
const CACHE_DIR =
  process.env.TRAIL_CACHE || path.join("/tmp", "terrane-activity-trails");
const OSM_API = "https://api.openstreetmap.org/api/0.6";
const USER_AGENT = "Terrane/0.1 (trail geometry; OpenStreetMap ODbL)";
const TARGETS = {
  hiking: {
    group: "mountains-trails",
    activities: new Set(["hiking", "backpacking", "trekking"]),
    limitEnv: "TRAIL_LIMIT_HIKING",
    defaultLimit: 500,
  },
  "trail-running": {
    group: "mountains-trails",
    activities: new Set(["trail-running"]),
    limitEnv: "TRAIL_LIMIT_TRAIL_RUNNING",
    defaultLimit: 300,
  },
  mtb: {
    group: "cycling-riding",
    activities: new Set(["mountain-biking"]),
    limitEnv: "TRAIL_LIMIT_MTB",
    defaultLimit: 300,
  },
  ski: {
    group: "snow-ice",
    activities: new Set([
      "alpine-skiing",
      "snowboarding",
      "ski-touring",
      "cross-country-skiing",
      "sledding",
      "snowshoeing",
    ]),
    limitEnv: "TRAIL_LIMIT_SKI",
    defaultLimit: 600,
  },
};

const onlyArg = process.argv.find((arg) => arg.startsWith("--only="));
const ONLY = onlyArg ? onlyArg.slice("--only=".length).split(",") : null;
const limitFor = (target) => {
  const entry = TARGETS[target];
  const raw = process.env[entry.limitEnv];
  if (raw === "all") return Infinity;
  const parsed = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : entry.defaultLimit;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const today = new Date().toISOString().slice(0, 10);
const errors = [];

function cachePath(kind, id) {
  return path.join(CACHE_DIR, kind, `${id}.json`);
}

async function readCache(kind, id) {
  const file = cachePath(kind, id);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

async function writeCache(kind, id, element) {
  const dir = path.join(CACHE_DIR, kind);
  mkdirSync(dir, { recursive: true });
  await writeFile(cachePath(kind, id), JSON.stringify(element));
}

function compactRelation(json, id) {
  const relation = json.elements.find((element) => element.type === "relation");
  if (!relation) return null;
  const nodes = new Map();
  const ways = new Map();
  for (const element of json.elements) {
    if (element.type === "node") nodes.set(element.id, [element.lon, element.lat]);
    if (element.type === "way") ways.set(element.id, element.nodes ?? []);
  }
  const members = [];
  for (const member of relation.members ?? []) {
    if (member.type !== "way") continue;
    const refs = ways.get(member.ref);
    if (!refs?.length) continue;
    const geometry = refs
      .map((ref) => nodes.get(ref))
      .filter(Boolean)
      .map(([lon, lat]) => ({ lon, lat }));
    if (geometry.length > 1) members.push({ type: "way", ref: member.ref, geometry });
  }
  return { type: "relation", id, tags: relation.tags ?? {}, members };
}

/**
 * Relations and ways come from the main OSM API, one small full response at a
 * time. The public Overpass mirrors repeatedly timed out on a handful of very
 * long routes, and one stalled batch should not hold the whole catalogue. The
 * compact geometry is cached separately so a rerun does not re-download the
 * nodes.
 */
const COMPACTORS = {
  relation: {
    compact: compactRelation,
    usable: (element) => element.members.length > 0,
    missing: "no member geometry",
  },
  way: {
    compact: compactWay,
    usable: () => true,
    missing: "no usable geometry",
  },
};

async function fetchCompactElements(kind, ids, progressEvery) {
  const { compact, usable, missing: missingReason } = COMPACTORS[kind];
  const found = new Map();
  for (let index = 0; index < ids.length; index += 1) {
    const id = ids[index];
    const cached = await readCache(`${kind}-geometry`, id);
    if (cached) {
      found.set(id, cached);
      continue;
    }
    try {
      const element = compact(await fetchOsmFull(kind, id, { cache: false }), id);
      if (!element || !usable(element)) {
        errors.push({ kind, id, reason: missingReason });
        continue;
      }
      await writeCache(`${kind}-geometry`, id, element);
      found.set(id, element);
    } catch (error) {
      errors.push({
        kind,
        id,
        reason: error instanceof Error ? error.message : "fetch failed",
      });
    }
    if (index % progressEvery === 0) {
      process.stdout.write(`  ${kind} ${index + 1}/${ids.length}\n`);
    }
  }
  return found;
}

function compactWay(json, id) {
  const way = json.elements.find((element) => element.type === "way");
  if (!way) return null;
  const nodes = new Map();
  for (const element of json.elements) {
    if (element.type === "node") nodes.set(element.id, [element.lon, element.lat]);
  }
  const geometry = (way.nodes ?? [])
    .map((ref) => nodes.get(ref))
    .filter(Boolean)
    .map(([lon, lat]) => ({ lon, lat }));
  if (geometry.length < 2) return null;
  return { type: "way", id, tags: way.tags ?? {}, geometry };
}

function linesFromOverpass(element) {
  if (element.type === "way") {
    return Array.isArray(element.geometry)
      ? [element.geometry.map((point) => [point.lon, point.lat])]
      : [];
  }
  if (element.type === "relation") {
    return (element.members ?? [])
      .filter((member) => member.type === "way" && Array.isArray(member.geometry))
      .map((member) => member.geometry.map((point) => [point.lon, point.lat]));
  }
  return [];
}

async function fetchOsmFull(kind, id, { cache = true } = {}) {
  const cached = cache ? await readCache(`${kind}-full`, id) : null;
  if (cached) return cached;
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${OSM_API}/${kind}/${id}/full.json`, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(180_000),
      });
      if (!response.ok) {
        lastError = `OSM API HTTP ${response.status}`;
        await sleep(2_000 + attempt * 3_000);
        continue;
      }
      const json = await response.json();
      if (cache) await writeCache(`${kind}-full`, id, json);
      await sleep(550);
      return json;
    } catch (error) {
      lastError = error instanceof Error ? error.message : "fetch failed";
      await sleep(2_000 + attempt * 3_000);
    }
  }
  throw new Error(lastError);
}

function geometryFromFull(elements) {
  const relation = elements.find((element) => element.type === "relation");
  if (!relation) return [];
  const nodes = new Map();
  const ways = new Map();
  for (const element of elements) {
    if (element.type === "node") nodes.set(element.id, [element.lon, element.lat]);
    if (element.type === "way") ways.set(element.id, element.nodes ?? []);
  }
  const lines = [];
  for (const member of relation.members ?? []) {
    if (member.type !== "way") continue;
    const refs = ways.get(member.ref);
    if (!refs?.length) continue;
    const line = refs.map((ref) => nodes.get(ref)).filter(Boolean);
    if (line.length > 1) lines.push(line);
  }
  return lines;
}

async function buildAppalachianTrail() {
  process.stdout.write("Appalachian Trail\n");
  try {
    const superRoute = await fetchOsmFull("relation", 156553);
    const superElement = superRoute.elements.find(
      (element) => element.type === "relation",
    );
    const childIds = (superElement?.members ?? [])
      .filter((member) => member.type === "relation")
      .map((member) => member.ref);
    if (!childIds.length) throw new Error("superroute has no state relations");

    const states = [];
    const rawLines = [];
    for (const id of childIds) {
      try {
        const child = await fetchOsmFull("relation", id);
        const childElement = child.elements.find(
          (element) => element.type === "relation",
        );
        const label = childElement?.tags?.description ?? `relation ${id}`;
        for (const state of statesFromTrailDescription(label)) {
          if (!states.includes(state)) states.push(state);
        }
        rawLines.push(...geometryFromFull(child.elements));
      } catch (error) {
        errors.push({
          kind: "at-relation",
          id,
          reason: error instanceof Error ? error.message : "fetch failed",
        });
      }
    }

    const stitched = stitchLines(rawLines);
    if (!stitched.length) throw new Error("no state geometry returned");
    const distanceKm =
      rawLines.reduce((total, line) => total + lineLengthKm(line), 0) || 0;
    const simplified = stitched
      .map((line) => simplifyLine(line, 180))
      .filter((line) => line.length > 1);
    const tags = superElement?.tags ?? {};
    return {
      route: {
        slug: "appalachian-trail",
        name: "Appalachian Trail",
        kind: "route",
        group: "mountains-trails",
        activities: ["hiking", "backpacking"],
        country: "United States",
        states,
        distanceKm: Number(distanceKm.toFixed(1)),
        difficulty: "intermediate",
        bbox: bboxOfLines(simplified),
        lines: simplified,
        sourceUrl: "https://www.openstreetmap.org/relation/156553",
        website: tags.website ?? "https://www.nps.gov/appa",
        wikipedia: tags.wikipedia ?? "en:Appalachian Trail",
        checkedAt: today,
      },
      points: rawLines.reduce((total, line) => total + line.length, 0),
    };
  } catch (error) {
    if (process.env.TRAIL_DEBUG) console.error(error);
    errors.push({
      kind: "at",
      id: 156553,
      reason: error instanceof Error ? error.message : "fetch failed",
    });
    return null;
  }
}

function stableRank(place) {
  return createHash("sha1").update(place.slug).digest("hex");
}

function pickTarget(place) {
  for (const [target, entry] of Object.entries(TARGETS)) {
    if ((place.activities ?? []).some((activity) => entry.activities.has(activity))) {
      return target;
    }
  }
  return null;
}

function buildTrail(place, target, element) {
  const rawLines = linesFromOverpass(element);
  if (!rawLines.length) return null;
  const stitched = stitchLines(rawLines);
  if (!stitched.length) return null;
  const distanceKm = rawLines.reduce(
    (total, line) => total + lineLengthKm(line),
    0,
  );
  /* Two decimals keeps a 30 m sled hill at 0.03 km instead of rounding it to
     zero; anything under five metres is not a useful line. */
  const roundedKm = Number(distanceKm.toFixed(2));
  if (!(roundedKm > 0)) return null;
  const simplified = stitched
    .map((line) => simplifyLine(line, 140))
    .filter((line) => line.length > 1);
  const bbox = bboxOfLines(simplified);
  if (!bbox) return null;
  const primaryActivity =
    (place.activities ?? []).find((activity) =>
      TARGETS[target].activities.has(activity),
    ) ?? place.activities?.[0] ?? "";
  return {
    slug: place.slug,
    name: place.name,
    group: TARGETS[target].group,
    activities: place.activities,
    osmType: place.osm.type,
    osmId: place.osm.id,
    difficulty: trailDifficulty(element.tags ?? {}, primaryActivity),
    distanceKm: roundedKm,
    bbox,
    lines: simplified,
    sourceUrl: `https://www.openstreetmap.org/${place.osm.type}/${place.osm.id}`,
  };
}

async function main() {
  const payload = JSON.parse(await readFile(PLACES_FILE, "utf8"));
  const places = payload.places ?? [];
  const selected = { hiking: [], "trail-running": [], mtb: [], ski: [] };

  for (const place of places) {
    if (!place.osm?.id) continue;
    const target = pickTarget(place);
    if (!target) continue;
    if (ONLY && !ONLY.includes(target)) continue;
    selected[target].push(place);
  }

  const coverage = {};
  for (const target of Object.keys(selected)) {
    const limit = limitFor(target);
    const unique = [...selected[target]].sort((a, b) =>
      stableRank(a).localeCompare(stableRank(b)),
    );
    const usable = unique.filter((place) => place.osm.type !== "node");
    selected[target] = Number.isFinite(limit) ? usable.slice(0, limit) : usable;
    coverage[target] = {
      selected: selected[target].length,
      eligible: usable.length,
      limit: Number.isFinite(limit) ? limit : "all",
    };
    process.stdout.write(
      `${target}: ${selected[target].length}/${usable.length} selected (limit ${
        Number.isFinite(limit) ? limit : "all"
      })\n`,
    );
  }

  const trails = [];
  for (const target of ["hiking", "trail-running", "mtb", "ski"]) {
    const entries = selected[target];
    if (!entries.length) continue;
    process.stdout.write(`Fetching ${target} geometry (${entries.length})\n`);
    const relationIds = entries
      .filter((place) => place.osm.type === "relation")
      .map((place) => place.osm.id);
    const wayIds = entries
      .filter((place) => place.osm.type === "way")
      .map((place) => place.osm.id);
    const relations = relationIds.length
      ? await fetchCompactElements("relation", relationIds, 20)
      : new Map();
    const ways = wayIds.length
      ? await fetchCompactElements("way", wayIds, 40)
      : new Map();
    for (const place of entries) {
      const element =
        place.osm.type === "relation"
          ? relations.get(place.osm.id)
          : ways.get(place.osm.id);
      if (!element) continue;
      const trail = buildTrail(place, target, element);
      if (trail) trails.push(trail);
      else {
        errors.push({
          kind: place.osm.type,
          id: place.osm.id,
          reason: "no usable geometry",
          name: place.name,
        });
      }
    }
  }

  let route = null;
  if (!ONLY || ONLY.includes("at")) {
    route = await buildAppalachianTrail();
  }

  trails.sort((a, b) => a.name.localeCompare(b.name));
  const routes = route?.route ? [route.route] : [];
  const output = {
    version: 1,
    checkedAt: today,
    attribution: {
      label: "OpenStreetMap",
      license: "ODbL 1.0",
      url: "https://www.openstreetmap.org/copyright",
    },
    coverage: {
      published: trails.length,
      points: trails.reduce(
        (total, trail) =>
          total + trail.lines.reduce((sum, line) => sum + line.length, 0),
        0,
      ),
      byTarget: coverage,
      routes: routes.length,
    },
    trails,
    routes,
  };

  mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(output));
  const report = {
    checkedAt: today,
    output: path.relative(ROOT, OUT_FILE),
    withGeometry: trails.length,
    routes: routes.length,
    requested: Object.fromEntries(
      Object.entries(selected).map(([target, entries]) => [target, entries.length]),
    ),
    points: output.coverage.points,
    failed: errors,
  };
  await writeFile(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(
    META_FILE,
    `${JSON.stringify(
      {
        checkedAt: today,
        trails: trails.length,
        routes: routes.length,
        points: output.coverage.points,
        route: routes[0]
          ? {
              slug: routes[0].slug,
              name: routes[0].name,
              states: routes[0].states.length,
              distanceKm: routes[0].distanceKm,
            }
          : null,
      },
      null,
      2,
    )}\n`,
  );

  process.stdout.write(
    `Wrote ${trails.length} trail lines and ${routes.length} route${
      routes.length === 1 ? "" : "s"
    } to ${path.relative(ROOT, OUT_FILE)}\n`,
  );
  if (errors.length) {
    process.stdout.write(`Failures: ${errors.length} (see ${path.relative(ROOT, REPORT_FILE)})\n`);
  }
}

await main();
