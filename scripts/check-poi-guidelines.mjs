#!/usr/bin/env node
/**
 * Enforce the POI admission rules in POI-GUIDELINES.md.
 *
 * This is a catalogue integrity check, not a field-access check. It reads the
 * published payloads and reports:
 *
 * - hard failures: malformed/missing identity, facility or closure names,
 *   duplicate identities, confirmed alias duplicates, and broken source or
 *   coordinate metadata;
 * - review items: distinct same-activity neighbours under 100 m, possible
 *   aliases whose qualifier is not a location, shared source URLs, missing
 *   regions, and low-quality coordinates.
 *
 * The 100 m review bucket is deliberately not a duplicate rule. Two dive-site
 * sculptures ten metres apart, two rapids in one gorge, or two trails in one
 * park are distinct destinations. A POI is removed or merged only when the
 * identity is the same, not merely because another activity record is nearby.
 *
 * Usage:
 *   node scripts/check-poi-guidelines.mjs
 *   node scripts/check-poi-guidelines.mjs --verbose
 *   node scripts/check-poi-guidelines.mjs --limit 40
 *
 * Exit status is non-zero when any hard violation exists. Review findings do
 * not fail the command.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import {
  facilityNameReason,
  malformedNameReason,
} from "./lib/activity-name-rules.mjs";
import { climbingDuplicateKey } from "./lib/climbing-audit.mjs";

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const limitIndex = args.indexOf("--limit");
const limit = limitIndex >= 0 ? Math.max(1, Number(args[limitIndex + 1]) || 20) : 20;

const ACTIVITY_GROUPS = [
  "climbing",
  "mountains-trails",
  "caving",
  "paddling",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
];
const CLOSURE_WORDS =
  /\b(?:private property|no access|no public access|no climbing|keep out|closed to (?:the )?public|access prohibited)\b/i;
const CLIMBING_PLACEHOLDER =
  /^(?:unknown|unnamed|no name|n\/a|tbd|test|placeholder|closed|construction)$/i;
const NUMERIC_NAME = /^(?:\d+(?:[.,]\d+)?|\d+(?:[-\s]\d+)*)$/;
const LOCATION_QUALIFIER =
  /\b(?:river|lake|see|reservoir|creek|falls|beach|bay|harbor|harbour|island|valley|gorge|canyon|park|forest|mountain|peak|range|glacier|fjord|sound|strait|peninsula|coast)\b/i;
const FACILITY_EXTRA = [
  [/\bwasserwacht\b/i, "water-rescue station"],
  [/\bsurf\s*(?:&|and)\s*glisse\b/i, "surf shop"],
  [
    /\b(?:surf|dive|diving|tauch|kite|paddle|canoe|kayak|bike|cycle|climb|hike|riding|reit)\w*\s*(?:shop|store|school|academy|club|centre|center|rentals?|rescue|station)\b/i,
    "activity business or facility",
  ],
  [/\b(?:rescue|lifeboat|coastguard)\s+(?:station|centre|center)\b/i, "rescue station"],
];

const findings = {
  hard: [],
  review: [],
};
const stats = {};

function hard(kind, record, message, detail = {}) {
  findings.hard.push({
    kind,
    slug: record.slug ?? record.key ?? "",
    name: record.name ?? "",
    country: record.country ?? "",
    message,
    ...detail,
  });
}

function review(kind, record, message, detail = {}) {
  findings.review.push({
    kind,
    slug: record.slug ?? record.key ?? "",
    name: record.name ?? "",
    country: record.country ?? "",
    message,
    ...detail,
  });
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function clean(value) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function normalize(value) {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * A bare name and a parenthetical qualifier are different things:
 *   "Scudders Falls" + "Scudders Falls (Delaware River)" -> alias candidate.
 *   "Südlicher Mooswaldsee (Ost)" + "(West)" -> two distinct sides; both have
 *   qualifiers, so neither is treated as an alias of the other.
 */
function nameParts(value) {
  const raw = clean(value);
  const match = raw.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  const base = normalize(match ? match[1] : raw);
  return { base, qualifier: match ? normalize(match[2]) : "" };
}

function hasLocationQualifier(value) {
  return LOCATION_QUALIFIER.test(value);
}

function distanceKm(left, right) {
  const radians = (value) => (value * Math.PI) / 180;
  const dLat = radians(right.lat - left.lat);
  const dLon = radians(right.lon - left.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(left.lat)) *
      Math.cos(radians(right.lat)) *
      Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointIsUsable(place) {
  return (
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lon) &&
    place.lat >= -90 &&
    place.lat <= 90 &&
    place.lon >= -180 &&
    place.lon <= 180 &&
    !(place.lat === 0 && place.lon === 0)
  );
}

function sharedActivity(left, right) {
  return (left.activities ?? []).some((activity) =>
    (right.activities ?? []).includes(activity),
  );
}

function facilityIssue(name) {
  const base = facilityNameReason(name);
  if (base) return base;
  for (const [pattern, reason] of FACILITY_EXTRA) {
    if (pattern.test(name)) return reason;
  }
  return null;
}

/** Climbing/cave/summit names may be short (K2, K6, H3) or a source code. */
function structuralNameReason(name) {
  const value = clean(name);
  if (!value) return "missing name";
  if (CLIMBING_PLACEHOLDER.test(value)) return "placeholder name";
  if (/https?:\/\/|www\.|<[a-z!/][^>]*>|[\u0000-\u001f]|\n|\t/i.test(value)) {
    return "markup or control text in name";
  }
  return null;
}

function metadataIssues(record, fields) {
  const issues = [];
  for (const field of fields) {
    if (field === "coordinates") {
      if (!pointIsUsable(record)) issues.push("missing or unusable coordinates");
      continue;
    }
    if (field === "activities") {
      if (!Array.isArray(record.activities) || !record.activities.length) {
        issues.push("missing activities");
      }
      continue;
    }
    if (field === "sources") {
      if (!Array.isArray(record.sources) || !record.sources.length) {
        issues.push("missing sources");
      }
      continue;
    }
    if (!clean(record[field])) issues.push(`missing ${field}`);
  }
  return issues;
}

function sourceIssues(place) {
  const issues = [];
  for (const source of place.sources ?? []) {
    if (!clean(source.label)) issues.push("source label is empty");
    if (!/^https:\/\//i.test(clean(source.url))) issues.push("source URL is not https");
    if (!clean(source.license)) issues.push("source licence is empty");
    if (!["official", "reference", "map"].includes(source.kind)) {
      issues.push(`unknown source kind “${source.kind ?? ""}”`);
    }
  }
  return [...new Set(issues)];
}

function gridKey(lat, lon, cell) {
  return `${Math.floor(lat / cell)}|${Math.floor(lon / cell)}`;
}

function nearbyPairs(places, radiusKm, cell) {
  const grid = new Map();
  for (const place of places) {
    if (!pointIsUsable(place)) continue;
    const key = gridKey(place.lat, place.lon, cell);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(place);
  }
  const pairs = [];
  for (const [key, list] of grid) {
    const [cellLat, cellLon] = key.split("|").map(Number);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const other = grid.get(`${cellLat + dx}|${cellLon + dy}`) ?? [];
        for (const left of list) {
          for (const right of other) {
            if ((left.slug ?? left.key) >= (right.slug ?? right.key)) continue;
            if (!sharedActivity(left, right)) continue;
            const distance = distanceKm(left, right);
            if (distance <= radiusKm) pairs.push({ left, right, distance });
          }
        }
      }
    }
  }
  return pairs;
}

function clusterSummary(pairs) {
  const parent = new Map();
  const size = new Map();
  const find = (key) => {
    let current = key;
    while (parent.get(current) !== current) current = parent.get(current);
    while (parent.get(key) !== current) {
      const next = parent.get(key);
      parent.set(key, current);
      key = next;
    }
    return current;
  };
  const union = (left, right) => {
    let a = find(left);
    let b = find(right);
    if (a === b) return;
    if ((size.get(a) ?? 1) < (size.get(b) ?? 1)) [a, b] = [b, a];
    parent.set(b, a);
    size.set(a, (size.get(a) ?? 1) + (size.get(b) ?? 1));
  };
  for (const { left, right } of pairs) {
    const a = left.slug ?? left.key;
    const b = right.slug ?? right.key;
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    union(a, b);
  }
  const roots = new Map();
  for (const key of parent.keys()) {
    const root = find(key);
    if (!roots.has(root)) roots.set(root, 0);
    roots.set(root, roots.get(root) + 1);
  }
  const clusters = [...roots.values()].filter((value) => value >= 2);
  return {
    nodes: parent.size,
    pairs: pairs.length,
    clusters: clusters.length,
    largest: clusters.length ? Math.max(...clusters) : 0,
  };
}

// ── Activity places ──────────────────────────────────────────────────────────
const activityPlaces = [];
/* Four L2 slug-hash chunks per category; the published records are the union. */
const ACTIVITY_CHUNK_COUNT = 4;
for (const group of ACTIVITY_GROUPS) {
  for (let chunk = 0; chunk < ACTIVITY_CHUNK_COUNT; chunk += 1) {
    const payload = readJson(
      `public/data/activity/${group}/${chunk}.json`,
    );
    for (const place of payload.places ?? []) {
      activityPlaces.push({ ...place, group });
    }
  }
}
stats.activity = activityPlaces.length;

const slugs = new Map();
const exactIdentity = new Map();
const activityByBase = new Map();
const activityBySource = new Map();
for (const place of activityPlaces) {
  const slug = clean(place.slug);
  if (!slug) hard("identity", place, "missing slug");
  else if (slugs.has(slug)) {
    hard("duplicate", place, `duplicate slug; already used by ${slugs.get(slug).slug}`);
  } else {
    slugs.set(slug, place);
  }

  const name = clean(place.name);
  const malformed = malformedNameReason(name);
  if (malformed) hard("name", place, malformed);
  const facility = facilityIssue(name);
  if (facility) hard("facility", place, `${facility}: “${name}”`);
  if (CLOSURE_WORDS.test(name)) {
    hard("legal", place, `closure/private-access wording in name: “${name}”`);
  }
  if (NUMERIC_NAME.test(name) || !/\p{L}/u.test(name)) {
    hard("name", place, "name has no discoverable place text");
  }

  for (const issue of metadataIssues(place, [
    "name",
    "country",
    "region",
    "summary",
    "access",
    "checkedAt",
    "coordinates",
    "activities",
    "sources",
  ])) {
    hard("metadata", place, issue);
  }
  if (place.activities?.some((activity) => !clean(activity))) {
    hard("metadata", place, "empty activity value");
  }
  for (const issue of sourceIssues(place)) hard("source", place, issue);

  if (pointIsUsable(place)) {
    const key = `${slug || normalize(name)}|${Math.round(place.lat * 1000)}|${Math.round(place.lon * 1000)}|${(place.activities ?? []).join(",")}`;
    if (exactIdentity.has(key)) {
      hard(
        "duplicate",
        place,
        `same name, coordinate and activity as ${exactIdentity.get(key).slug}`,
      );
    } else {
      exactIdentity.set(key, place);
    }
  }

  const base = nameParts(name);
  if (base.base.length >= 4) {
    if (!activityByBase.has(base.base)) activityByBase.set(base.base, []);
    activityByBase.get(base.base).push(place);
  }
  for (const source of place.sources ?? []) {
    const key = clean(source.url);
    if (!key) continue;
    if (!activityBySource.has(key)) activityBySource.set(key, []);
    activityBySource.get(key).push(place);
  }
}

// Confirmed alias duplicate: one bare name, one parenthetical location
// qualifier, shared activity, same country, within 2 km. This catches
// Scudders Falls (Delaware River) / Scudders Falls. A qualifier such as
// "(East)", "(Tour 2)", "(Boot)" or "(variant)" is not an alias by itself.
for (const list of activityByBase.values()) {
  if (list.length < 2) continue;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const left = list[i];
      const right = list[j];
      if (!sharedActivity(left, right)) continue;
      if (normalize(left.country) !== normalize(right.country)) continue;
      const leftParts = nameParts(left.name);
      const rightParts = nameParts(right.name);
      if (Boolean(leftParts.qualifier) === Boolean(rightParts.qualifier)) continue;
      const qualified = leftParts.qualifier ? leftParts : rightParts;
      if (!hasLocationQualifier(qualified.qualifier)) continue;
      const distance = distanceKm(left, right);
      if (distance > 2) continue;
      hard(
        "duplicate",
        right,
        `alias duplicate of ${left.slug}: same base name and activity at ${distance.toFixed(2)} km`,
        { against: left.slug, distanceKm: Number(distance.toFixed(3)) },
      );
    }
  }
}

// Same full normalized name + shared activity within 2 km is a hard duplicate.
for (const { left, right } of nearbyPairs(activityPlaces, 2, 0.02)) {
  if (normalize(left.name) !== normalize(right.name)) continue;
  if (normalize(left.country) !== normalize(right.country)) continue;
  hard("duplicate", right, `same name and activity as ${left.slug} within 2 km`);
}

const closePairs = nearbyPairs(activityPlaces, 0.1, 0.005);
const closeClusters = clusterSummary(closePairs);
for (const pair of closePairs) {
  review(
    "nearby-same-activity",
    pair.right,
    `${pair.left.slug} / ${pair.right.slug}: ${pair.distance.toFixed(3)} km apart; distinct names stay separate unless identity matches`,
    { against: pair.left.slug },
  );
}

for (const [url, list] of activityBySource) {
  if (list.length < 2) continue;
  const unique = [...new Map(list.map((place) => [place.slug, place])).values()];
  if (unique.length < 2) continue;
  review(
    "shared-source",
    unique[1],
    `source URL reused by ${unique[0].slug}${unique.length > 2 ? ` and ${unique.length - 1} others` : ""}`,
    { sourceUrl: url },
  );
}

// ── Climbing areas ───────────────────────────────────────────────────────────
const climbingRows = [];
for (const file of readdirSync("data/climbing-spots")) {
  if (!file.endsWith(".json")) continue;
  climbingRows.push(...readJson(path.join("data/climbing-spots", file)));
}
const climbing = climbingRows
  .filter((row) => row[10] !== 0)
  .map((row) => ({
    name: row[0],
    key: row[1],
    country: row[2],
    region: row[3],
    lat: row[4],
    lon: row[5],
    kind: row[6],
    parentKey: row[7],
    auditCode: row[10],
    hasRecorded: row[12],
    slug: row[1],
  }));
stats.climbing = { source: climbingRows.length, published: climbing.length };

const climbingSlugs = new Map();
const climbingNameParent = new Map();
const climbingDuplicatePoint = new Map();
for (const spot of climbing) {
  if (climbingSlugs.has(spot.key)) {
    hard("duplicate", spot, `duplicate climbing key; already used by ${climbingSlugs.get(spot.key).key}`);
  } else {
    climbingSlugs.set(spot.key, spot);
  }
  const nameIssue = structuralNameReason(spot.name);
  if (nameIssue) hard("name", spot, nameIssue);
  const facility = facilityIssue(spot.name);
  if (facility) review("facility-name", spot, `${facility}: “${spot.name}” (climbing names may be named after a nearby facility)`);
  if (CLOSURE_WORDS.test(spot.name)) {
    hard("legal", spot, `closure/private-access wording in name: “${spot.name}”`);
  }
  for (const issue of metadataIssues(spot, ["name", "country", "coordinates"])) {
    if (issue.includes("coordinates")) {
      review("coordinate-quality", spot, "published without a usable coordinate; page is hierarchy-only");
    } else {
      hard("metadata", spot, issue);
    }
  }
  if (!clean(spot.region)) review("metadata", spot, "missing region");
  const normalized = normalize(spot.name);
  const key = `${normalized}|${spot.parentKey ?? ""}|${spot.kind}`;
  if (!climbingNameParent.has(key)) climbingNameParent.set(key, []);
  climbingNameParent.get(key).push(spot);
  const duplicateKey = climbingDuplicateKey([
    spot.name,
    spot.key,
    spot.country,
    spot.region,
    spot.lat,
    spot.lon,
  ]);
  if (duplicateKey) {
    if (!climbingDuplicatePoint.has(duplicateKey)) {
      climbingDuplicatePoint.set(duplicateKey, []);
    }
    climbingDuplicatePoint.get(duplicateKey).push(spot);
  }
}
for (const list of climbingDuplicatePoint.values()) {
  if (list.length < 2) continue;
  for (let i = 1; i < list.length; i += 1) {
    hard(
      "duplicate",
      list[i],
      `same name at the same point as ${list[0].key}; one place must be merged or suppressed`,
      { against: list[0].key },
    );
  }
}
for (const list of climbingNameParent.values()) {
  if (list.length < 2) continue;
  for (let i = 1; i < list.length; i += 1) {
    review(
      "possible-duplicate",
      list[i],
      `same name, parent and kind as ${list[0].key}; confirm before merging`,
      { against: list[0].key },
    );
  }
}

// ── Caves ────────────────────────────────────────────────────────────────────
const caveRows = [];
for (const file of readdirSync("data/caves")) {
  if (!file.endsWith(".json")) continue;
  caveRows.push(...readJson(path.join("data/caves", file)));
}
const publishedCaves = caveRows.filter(
  (row) => [0, 1, 6].includes(row[22]) && row[23] === 0,
);
const caveSystems = new Map();
for (const row of publishedCaves) {
  const systemKey = row[19] || row[1];
  if (!caveSystems.has(systemKey)) caveSystems.set(systemKey, []);
  caveSystems.get(systemKey).push(row);
}
stats.caves = {
  sourceRows: caveRows.length,
  publishedEntrances: publishedCaves.length,
  publishedSystems: caveSystems.size,
};

const caveNames = new Map();
for (const [systemKey, rows] of caveSystems) {
  const primary = rows[0];
  const cave = {
    slug: systemKey,
    key: systemKey,
    name: primary[21] || primary[0],
    country: primary[2],
    lat: primary[3],
    lon: primary[4],
  };
  const malformed = structuralNameReason(cave.name);
  if (malformed) hard("name", cave, malformed);
  const facility = facilityIssue(cave.name);
  if (facility) hard("facility", cave, `${facility}: “${cave.name}”`);
  if (CLOSURE_WORDS.test(cave.name)) {
    hard("legal", cave, `closure/private-access wording in name: “${cave.name}”`);
  }
  for (const issue of metadataIssues(cave, ["name", "country", "coordinates"])) {
    if (issue.includes("coordinates")) review("coordinate-quality", cave, issue);
    else hard("metadata", cave, issue);
  }
  const key = `${normalize(cave.name)}|${normalize(cave.country)}`;
  if (!caveNames.has(key)) caveNames.set(key, []);
  caveNames.get(key).push(cave);
}
for (const list of caveNames.values()) {
  if (list.length < 2) continue;
  for (let i = 1; i < list.length; i += 1) {
    review(
      "possible-duplicate",
      list[i],
      `same cave name and country as ${list[0].slug}; confirm before merging`,
      { against: list[0].slug },
    );
  }
}

// ── Summits and ranges ───────────────────────────────────────────────────────
const summitData = readJson("data/world-summits.json");
const summits = summitData.records ?? [];
stats.summits = summits.length;
const summitNames = new Map();
const ranges = new Map();
for (const summit of summits) {
  const summitRecord = {
    ...summit,
    slug: summit.slug,
    key: summit.slug,
    lat: summit.lat,
    lon: summit.lon,
  };
  const malformed = structuralNameReason(summit.name);
  if (malformed) hard("name", summitRecord, malformed);
  if (CLOSURE_WORDS.test(summit.name)) {
    hard("legal", summitRecord, `closure/private-access wording in name: “${summit.name}”`);
  }
  for (const issue of metadataIssues(summitRecord, ["name", "country", "coordinates"])) {
    hard("metadata", summitRecord, issue);
  }
  const key = `${normalize(summit.name)}|${normalize(summit.country)}`;
  if (!summitNames.has(key)) summitNames.set(key, []);
  summitNames.get(key).push(summitRecord);
  if (clean(summit.range)) {
    const rangeKey = `${normalize(summit.range)}|${normalize(summit.country)}`;
    ranges.set(rangeKey, (ranges.get(rangeKey) ?? 0) + 1);
  } else {
    review("metadata", summitRecord, "no range label; summit still has a specific identity");
  }
}
for (const list of summitNames.values()) {
  if (list.length < 2) continue;
  for (let i = 1; i < list.length; i += 1) {
    const a = list[0];
    const b = list[i];
    if (pointIsUsable(a) && pointIsUsable(b) && distanceKm(a, b) <= 2) {
      hard("duplicate", b, `same summit name and country as ${a.slug} within 2 km`);
    } else {
      review("possible-duplicate", b, `same summit name and country as ${a.slug}`);
    }
  }
}
stats.ranges = ranges.size;
stats.unnamedRanges = [...ranges.keys()].filter((key) => !key.split("|")[0]).length;

// ── Report ───────────────────────────────────────────────────────────────────
const hardByKind = new Map();
for (const finding of findings.hard) {
  hardByKind.set(finding.kind, (hardByKind.get(finding.kind) ?? 0) + 1);
}
const reviewByKind = new Map();
for (const finding of findings.review) {
  reviewByKind.set(finding.kind, (reviewByKind.get(finding.kind) ?? 0) + 1);
}

const gate = JSON.parse(
  readFileSync(path.join("public", "data", "verification.json"), "utf8"),
);
console.log("POI guideline check");
console.log(
  `Activity: ${stats.activity.toLocaleString("en-US")} shipped places across ${ACTIVITY_GROUPS.length} bundles (${gate.counts.activity.seen.toLocaleString("en-US")} source-admitted).`,
);
console.log(
  `Climbing: ${gate.counts.climbing.verified.toLocaleString("en-US")} shipped of ${stats.climbing.published.toLocaleString("en-US")} source-admitted (${stats.climbing.source.toLocaleString("en-US")} source rows).`,
);
console.log(
  `Caves: ${gate.counts.cave.verified} shipped systems; ${stats.caves.publishedSystems} source-admitted systems / ${stats.caves.publishedEntrances} entrances from ${stats.caves.sourceRows.toLocaleString("en-US")} source rows.`,
);
console.log(
  `Summits: ${gate.counts.peak.verified} shipped peak activities; ${stats.summits.toLocaleString("en-US")} world-index records; ${stats.ranges.toLocaleString("en-US")} source range labels.`,
);
console.log(
  `Nearby same-activity review: ${closeClusters.pairs} pairs in ${closeClusters.clusters} clusters under 100 m (largest ${closeClusters.largest}); distinct places are not merged.`,
);
console.log("");

const printFindings = (label, list) => {
  console.log(`${label}: ${list.length}`);
  const shown = verbose ? list : list.slice(0, limit);
  for (const finding of shown) {
    const context = finding.against ? ` [against ${finding.against}]` : "";
    console.log(
      `  [${finding.kind}] ${finding.slug} — ${finding.name} — ${finding.message}${context}`,
    );
  }
  if (!verbose && list.length > shown.length) {
    console.log(`  … ${list.length - shown.length} more (rerun with --verbose)`);
  }
};

printFindings("Hard violations", findings.hard);
console.log(
  `  by kind: ${[...hardByKind.entries()].map(([kind, count]) => `${kind} ${count}`).join(", ") || "none"}`,
);
console.log("");
printFindings("Review findings", findings.review);
console.log(
  `  by kind: ${[...reviewByKind.entries()].map(([kind, count]) => `${kind} ${count}`).join(", ") || "none"}`,
);

if (findings.hard.length) {
  console.error(
    `\nFAIL: ${findings.hard.length} hard POI guideline violation(s); see POI-GUIDELINES.md.`,
  );
  process.exitCode = 1;
} else {
  console.log("\nPASS: no hard POI guideline violations.");
}
