/**
 * Refresh the climbing spot catalogue.
 *
 * Source: OpenBeta (https://openbeta.io), whose climbing data is CC0 1.0.
 * Many of its area records carry the Mountain Project area id; those spots get
 * a direct outbound link to mountainproject.com. Areas without an MP id keep an
 * OpenBeta identity and offer a Mountain Project search link instead.
 *
 * We store location facts only: name, hierarchy, coordinates and the source
 * key. Mountain Project's own descriptions, routes, photos and grades are never
 * fetched or copied. Mountain Project's terms prohibit crawling its site.
 *
 * Output:
 *   public/data/climbing-spots/<bucket>.json   compact spot records
 *   src/data/climbingSpotsMeta.ts              counts used before the data loads
 *
 * The snapshot is only written after a complete fetch and validation, so a
 * failed or truncated API response never erases the previous catalogue.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const ENDPOINT = "https://api.openbeta.io/";
const BUCKET_COUNT = 32;
const PAGE_SIZE = 500;
const MIN_EXPECTED_SPOTS = 35_000;
const OUT_DIR = "data/climbing-spots";
const META_FILE = "src/data/climbingSpotsMeta.ts";

const AREAS_QUERY = `
  query Areas($limit: Int!, $offset: Int!) {
    areas(limit: $limit, offset: $offset) {
      areaName
      uuid
      pathTokens
      metadata {
        mp_id
        leaf
        isBoulder
        lat
        lng
      }
      aggregate {
        byDiscipline {
          trad { total }
          sport { total }
          bouldering { total }
          deepwatersolo { total }
          alpine { total }
          snow { total }
          ice { total }
          mixed { total }
          aid { total }
          tr { total }
        }
      }
    }
  }
`;

async function graphql(query, variables) {
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        throw new Error(`OpenBeta returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (payload.errors?.length) {
        throw new Error(payload.errors.map((error) => error.message).join("; "));
      }
      return payload.data;
    } catch (error) {
      lastError = error;
      const wait = attempt * 2_000;
      console.warn(
        `OpenBeta request failed (attempt ${attempt}/5): ${error.message}. Retrying in ${wait / 1000}s.`,
      );
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw lastError;
}

async function fetchAreas() {
  const all = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const data = await graphql(AREAS_QUERY, { limit: PAGE_SIZE, offset });
    const page = data.areas ?? [];
    all.push(...page);
    process.stdout.write(`\rFetched ${all.length} OpenBeta areas…`);
    if (page.length < PAGE_SIZE) break;
  }
  process.stdout.write("\n");
  return all;
}

/** A lower-case ASCII slug fragment; the stable key makes the URL unique. */
function slugify(value) {
  return (
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "spot"
  );
}

function roundCoordinate(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 100_000) / 100_000
    : null;
}

/**
 * Classify a coordinate the same way the app does. A whole-degree point is a
 * regional source default rather than a surveyed location, and 0,0 is missing.
 */
function coordinateClass(lat, lon) {
  if (
    lat === null ||
    lon === null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    (lat === 0 && lon === 0)
  ) {
    return "missing";
  }
  return Number.isInteger(lat) && Number.isInteger(lon) ? "coarse" : "mapped";
}

function kindOf(metadata) {
  if (metadata.isBoulder === true) return "b";
  if (metadata.leaf === true) return "c";
  return "a";
}

/** The discipline totals OpenBeta aggregates from the climbs under an area. */
const DISCIPLINE_CODES = [
  "trad",
  "sport",
  "bouldering",
  "deepwatersolo",
  "alpine",
  "snow",
  "ice",
  "mixed",
  "aid",
  "tr",
];

function disciplinesOf(area) {
  const breakdown = area.aggregate?.byDiscipline ?? {};
  return DISCIPLINE_CODES.map((code) => [
    code,
    Number(breakdown[code]?.total) || 0,
  ])
    .filter(([, total]) => total > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
}

/**
 * The MP id is the best key: stable, numeric and directly linkable. Areas that
 * OpenBeta imported without an MP id keep their OpenBeta uuid instead. The
 * country node itself and the 50 US state nodes are navigation, not climbing
 * spots, and are dropped.
 */
function keyFor(area, country) {
  const mpId = String(area.metadata?.mp_id ?? "").trim();
  if (/^\d+$/.test(mpId)) return mpId;
  if (area.pathTokens.length < 2) return null;
  if (country === "USA" && area.pathTokens.length === 2) return null;
  const uuid = String(area.uuid ?? "").replace(/[^0-9a-f]/gi, "").toLowerCase();
  if (uuid.length < 12) return null;
  return `ob${uuid.slice(0, 12)}`;
}

function buildSpots(rawAreas) {
  const byKey = new Map();

  for (const area of rawAreas) {
    const tokens = (area.pathTokens ?? []).filter(Boolean);
    const country = tokens[0] ?? "Unknown";
    const key = keyFor(area, country);
    if (!key) continue;
    if (!area.areaName?.trim()) continue;

    const candidate = {
      name: area.areaName.trim(),
      key,
      country,
      region: tokens.slice(1, -1).join(" › "),
      lat: roundCoordinate(area.metadata?.lat),
      lon: roundCoordinate(area.metadata?.lng),
      kind: kindOf(area.metadata ?? {}),
      disciplines: disciplinesOf(area),
      tokens,
      depth: tokens.length,
    };

    const existing = byKey.get(key);
    /* The same source area can surface twice in the hierarchy dump. Keep the
       deepest path, which carries the most useful region breadcrumb. */
    if (!existing || candidate.depth > existing.depth) byKey.set(key, candidate);
  }

  return [...byKey.values()].sort((a, b) => {
    const aNumeric = /^\d+$/.test(a.key);
    const bNumeric = /^\d+$/.test(b.key);
    if (aNumeric && bNumeric) return Number(a.key) - Number(b.key);
    if (aNumeric) return -1;
    if (bNumeric) return 1;
    return a.key.localeCompare(b.key);
  });
}

/**
 * Attach each area to the parent named by its path, and record which shards
 * hold its children. A country or US state parent is not published, so those
 * spots correctly have no parent page.
 */
function withHierarchy(spots) {
  const keyByPath = new Map();
  for (const spot of spots) keyByPath.set(spot.tokens.join("\u0000"), spot.key);

  const childrenByParent = new Map();
  for (const spot of spots) {
    const parentPath = spot.tokens.slice(0, -1).join("\u0000");
    const parentKey = keyByPath.get(parentPath) ?? null;
    spot.parentKey = parentKey;
    if (parentKey) {
      const children = childrenByParent.get(parentKey) ?? [];
      children.push(spot);
      childrenByParent.set(parentKey, children);
    }
  }

  for (const spot of spots) {
    const buckets = (childrenByParent.get(spot.key) ?? []).map((child) =>
      bucketOf(child.key),
    );
    spot.childBuckets = [...new Set(buckets)].sort((a, b) => a - b);
  }

  return spots;
}

async function readPreviousKeys() {
  const keys = new Set();
  try {
    const files = await readdir(OUT_DIR);
    for (const file of files.filter((name) => name.endsWith(".json"))) {
      const rows = JSON.parse(await readFile(path.join(OUT_DIR, file), "utf8"));
      for (const row of rows) keys.add(String(row[1]));
    }
  } catch {
    // First run: there is no previous snapshot to compare against.
  }
  return keys;
}

function bucketOf(key) {
  if (/^\d+$/.test(key)) return Number(key) % BUCKET_COUNT;
  return Number.parseInt(key.slice(2, 10), 16) % BUCKET_COUNT;
}

async function main() {
  const raw = await fetchAreas();
  const spots = withHierarchy(buildSpots(raw));

  if (spots.length < MIN_EXPECTED_SPOTS) {
    throw new Error(
      `Only ${spots.length} spots were found; refusing to replace the catalogue (minimum ${MIN_EXPECTED_SPOTS}).`,
    );
  }

  const previousKeys = await readPreviousKeys();
  const currentKeys = new Set(spots.map((spot) => spot.key));
  const added = spots.filter((spot) => !previousKeys.has(spot.key)).length;
  const removed = [...previousKeys].filter((key) => !currentKeys.has(key)).length;

  const buckets = Array.from({ length: BUCKET_COUNT }, () => []);
  for (const spot of spots) {
    buckets[bucketOf(spot.key)].push([
      spot.name,
      spot.key,
      spot.country,
      spot.region,
      spot.lat,
      spot.lon,
      spot.kind,
      spot.parentKey,
      spot.childBuckets,
      spot.disciplines,
    ]);
  }

  await mkdir(OUT_DIR, { recursive: true });
  for (let index = 0; index < buckets.length; index += 1) {
    const body =
      "[\n" +
      buckets[index].map((row) => JSON.stringify(row)).join(",\n") +
      (buckets[index].length ? "\n" : "") +
      "]\n";
    await writeFile(path.join(OUT_DIR, `${index}.json`), body, "utf8");
  }

  const generatedAt = new Date().toISOString().slice(0, 10);
  const countries = new Set(spots.map((spot) => spot.country)).size;
  const linked = spots.filter((spot) => /^\d+$/.test(spot.key)).length;
  const roots = spots.filter((spot) => !spot.parentKey).length;
  const withRegion = spots.filter((spot) => spot.region.trim()).length;
  const coordinates = { mapped: 0, coarse: 0, missing: 0 };
  for (const spot of spots) {
    coordinates[coordinateClass(spot.lat, spot.lon)] += 1;
  }
  const meta = `/**
 * Generated by scripts/sync-climbing-spots.mjs. Do not edit by hand.
 *
 * OpenBeta publishes its climbing data under CC0 1.0. Each record keeps the
 * place name, hierarchy, coordinates, the source key used for the outbound
 * Mountain Project link or search, and OpenBeta's discipline totals.
 */
export const CLIMBING_SPOTS_META = {
  generatedAt: ${JSON.stringify(generatedAt)},
  count: ${spots.length},
  roots: ${roots},
  mountainProjectLinked: ${linked},
  withDisciplines: ${spots.filter((spot) => spot.disciplines.length).length},
  withRegion: ${withRegion},
  /* A whole-degree source point is a regional default, not a surveyed crag;
     0,0 is treated as missing. The records stay in the catalogue, but neither
     class is used for distance or globe placement. */
  mappedCoordinates: ${coordinates.mapped},
  coarseCoordinates: ${coordinates.coarse},
  missingCoordinates: ${coordinates.missing},
  countries: ${countries},
  bucketCount: ${BUCKET_COUNT},
  source: "OpenBeta",
  sourceUrl: "https://openbeta.io",
  license: "CC0 1.0",
} as const;
`;
  await writeFile(META_FILE, meta, "utf8");

  const parented = spots.filter((spot) => spot.parentKey).length;
  const withChildren = spots.filter((spot) => spot.childBuckets.length).length;
  console.log(
    `Wrote ${spots.length} climbing spots across ${BUCKET_COUNT} buckets (${countries} countries, ${linked} directly linked to Mountain Project).`,
  );
  console.log(
    `Hierarchy: ${parented} spots attached to a parent, ${withChildren} spots with children.`,
  );
  console.log(
    `Disciplines: ${spots.filter((spot) => spot.disciplines.length).length} spots carry at least one recorded style.`,
  );
  console.log(`New: ${added}. Removed: ${removed}. Generated ${generatedAt}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
