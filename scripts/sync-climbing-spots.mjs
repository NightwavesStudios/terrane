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
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  auditClimbingRows,
  writeClimbingOutputs,
} from "./lib/climbing-audit.mjs";

const ENDPOINT = "https://api.openbeta.io/";
const PAGE_SIZE = 500;
const MIN_EXPECTED_SPOTS = 35_000;
const MIN_EXPECTED_PUBLISHED = 40_000;
const MIN_EXPECTED_VERIFIED = 300;
const OUT_DIR = "data/climbing-spots";
const VERIFICATION_FILE = "data/climbing-verification.json";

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

async function readPreviousPublishedKeys() {
  const keys = new Set();
  try {
    const files = await readdir(OUT_DIR);
    for (const file of files.filter((name) => name.endsWith(".json"))) {
      const rows = JSON.parse(await readFile(path.join(OUT_DIR, file), "utf8"));
      for (const row of rows) {
        /* A pre-audit shard has no code; treat it as published. */
        if (row[10] !== 0) keys.add(String(row[1]));
      }
    }
  } catch {
    // First run: there is no previous snapshot to compare against.
  }
  return keys;
}

async function main() {
  const raw = await fetchAreas();
  const spots = withHierarchy(buildSpots(raw));

  if (spots.length < MIN_EXPECTED_SPOTS) {
    throw new Error(
      `Only ${spots.length} spots were found; refusing to replace the catalogue (minimum ${MIN_EXPECTED_SPOTS}).`,
    );
  }

  let verification;
  try {
    verification = JSON.parse(await readFile(VERIFICATION_FILE, "utf8"));
  } catch {
    throw new Error(
      `${VERIFICATION_FILE} is missing; refusing to write an unaudited catalogue. Run npm run sync:climbing-verification first.`,
    );
  }

  const sourceRows = spots.map((spot) => [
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
  /* A source deletion is not a floating verification key. Drop keys that no
     longer resolve for this audit; the weekly verification pass rewrites the
     snapshot without them. */
  const sourceKeys = new Set(sourceRows.map((row) => row[1]));
  const verificationForAudit = {
    ...verification,
    records: Object.fromEntries(
      Object.entries(verification.records ?? {}).filter(([key]) =>
        sourceKeys.has(key),
      ),
    ),
  };
  const droppedVerificationKeys =
    Object.keys(verification.records ?? {}).length -
    Object.keys(verificationForAudit.records).length;
  const audit = auditClimbingRows(sourceRows, verificationForAudit);
  if (audit.failedChecks.length) {
    throw new Error(
      `The climbing audit failed: ${audit.failedChecks
        .map(([check, count]) => `${check}=${count}`)
        .join(", ")}`,
    );
  }
  if (audit.counts.published < MIN_EXPECTED_PUBLISHED) {
    throw new Error(
      `Only ${audit.counts.published} activity records passed the audit; refusing to replace the catalogue (minimum ${MIN_EXPECTED_PUBLISHED}).`,
    );
  }
  if (audit.counts.verified < MIN_EXPECTED_VERIFIED) {
    throw new Error(
      `Only ${audit.counts.verified} verified records remain; refusing to drop the verification tier below ${MIN_EXPECTED_VERIFIED}.`,
    );
  }

  /* A source deletion is not a floating verification key. The audit has
     already ignored the stale keys; rewrite the snapshot so the next run and
     the tests see the same set. The weekly pass still does the full recheck. */
  if (droppedVerificationKeys > 0) {
    const byReason = {};
    const byCountry = {};
    const countryByKey = new Map(sourceRows.map((row) => [row[1], row[2]]));
    for (const [key, record] of Object.entries(verificationForAudit.records)) {
      byReason[record.reason] = (byReason[record.reason] ?? 0) + 1;
      const country = countryByKey.get(key) ?? "Unknown";
      byCountry[country] = (byCountry[country] ?? 0) + 1;
    }
    const pruned = {
      ...verification,
      counts: {
        ...verification.counts,
        spots: audit.counts.total,
        published: audit.counts.published,
        verified: Object.keys(verificationForAudit.records).length,
        recorded: audit.counts.recorded,
        activityContainers: audit.counts.activityContainers,
        sourceOnly: audit.counts.sourceOnly,
        byReason,
        byCountry,
      },
      records: verificationForAudit.records,
    };
    await writeFile(
      VERIFICATION_FILE,
      `${JSON.stringify(pruned, null, 2)}\n`,
      "utf8",
    );
    console.warn(
      `Pruned ${droppedVerificationKeys} verification keys that no longer resolve to a source row.`,
    );
  }

  const previousKeys = await readPreviousPublishedKeys();
  const currentKeys = new Set(
    audit.auditedRows
      .filter((row) => row[10] !== 0)
      .map((row) => row[1]),
  );
  const added = [...currentKeys].filter((key) => !previousKeys.has(key)).length;
  const removed = [...previousKeys].filter((key) => !currentKeys.has(key)).length;

  await writeClimbingOutputs(audit);

  const { counts } = audit;
  console.log(
    `Wrote ${counts.published.toLocaleString("en-US")} published climbing areas ` +
      `from ${counts.total.toLocaleString("en-US")} source rows ` +
      `(${counts.verified.toLocaleString("en-US")} verified, ` +
      `${counts.admissionBlocked.toLocaleString("en-US")} blocked by admission, ` +
      `${counts.countries} countries, ` +
      `${counts.mountainProjectLinked.toLocaleString("en-US")} linked to Mountain Project).`,
  );
  console.log(
    `Disciplines: ${counts.withDisciplines.toLocaleString("en-US")} published spots carry at least one recorded style; ` +
      `${counts.sourceOnly.toLocaleString("en-US")} are source-only and ` +
      `${counts.activityContainers.toLocaleString("en-US")} are containers with no recorded climb of their own.`,
  );
  console.log(`New: ${added}. Removed: ${removed}. Generated ${audit.report.generatedAt}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
