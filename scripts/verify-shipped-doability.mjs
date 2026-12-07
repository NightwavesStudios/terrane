#!/usr/bin/env node
/**
 * Fail-closed check of the catalogue that actually ships.
 *
 * This is deliberately smaller than `verify-poi-doability`: that command
 * evaluates the whole source catalogue and writes the manifest. This command
 * proves the public payloads and count surfaces contain exactly the passing
 * verdicts, and that every passing verdict records the source URL and check
 * timestamp that admitted it.
 *
 * Exit code is non-zero on any mismatch. It reads only committed/in-repo data,
 * so it is safe in CI and after a cached verification run.
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import {
  importBundledModule,
  readJson,
  writeJson,
} from "./lib/script-utils.mjs";

const ROOT = process.cwd();
const MANIFEST = path.join(ROOT, "public", "data", "verification.json");
const EVIDENCE = path.join(ROOT, "data", "poi-doability-evidence.json");
const REPORT = path.join(ROOT, "data", "poi-shipped-report.json");
const ACTIVITY_DIR = path.join(ROOT, "public", "data", "activity");
const CATEGORY_TO_RECORDS = {
  activity: "activities",
  climbing: "climbing",
  cave: "caves",
  peak: "peaks",
};
const GROUPS = [
  "climbing",
  "mountains-trails",
  "caving",
  "paddling",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
];

function collectActivityPlaces() {
  const places = [];
  for (const group of GROUPS) {
    for (let chunk = 0; chunk < 4; chunk += 1) {
      const file = path.join(ACTIVITY_DIR, group, `${chunk}.json`);
      places.push(...(readJson(file).places ?? []));
    }
  }
  return places;
}

function collectCatalogueRows(directory) {
  const rows = [];
  for (const file of readdirSync(directory)
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number(left) - Number(right))) {
    rows.push(...readJson(path.join(directory, file)));
  }
  return rows;
}

const errors = [];
const manifest = readJson(MANIFEST);
const evidence = readJson(EVIDENCE);
const verified = {
  activity: new Set(manifest.verified?.activity ?? []),
  climbing: new Set(manifest.verified?.climbing ?? []),
  cave: new Set(manifest.verified?.cave ?? []),
  peak: new Set(manifest.verified?.peak ?? []),
};

for (const [kind, set] of Object.entries(verified)) {
  const expected = manifest.counts?.[kind]?.verified;
  if (set.size !== expected) {
    errors.push(
      `${kind}: manifest verified set has ${set.size} keys, counts say ${expected}`,
    );
  }
  const rows = evidence.records?.[CATEGORY_TO_RECORDS[kind]] ?? [];
  if (!Array.isArray(rows)) {
    errors.push(`${kind}: evidence records are malformed`);
  }
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row) || row.length < 3) {
      errors.push(`${kind}: evidence row is malformed`);
      continue;
    }
    const [id, sourceUrl, checkedAt] = row;
    if (seen.has(id)) {
      errors.push(`${kind}:${id} has duplicate evidence`);
    }
    seen.add(id);
    if (!set.has(id)) {
      errors.push(`${kind}:${id} has evidence but is not in the manifest`);
    }
    if (!sourceUrl || !/^https?:\/\//i.test(String(sourceUrl))) {
      errors.push(`${kind}:${id} has no recorded evidence URL`);
    }
    if (!checkedAt || Number.isNaN(Date.parse(String(checkedAt)))) {
      errors.push(`${kind}:${id} has no valid check timestamp`);
    }
  }
  for (const key of set) {
    if (!seen.has(key)) {
      errors.push(`${kind}:${key} has no evidence URL or check timestamp`);
    }
  }
  if (seen.size !== set.size) {
    errors.push(
      `${kind}: ${seen.size} evidence records but ${set.size} manifest keys`,
    );
  }
}

const activityPlaces = collectActivityPlaces();
const activityKeys = activityPlaces.map((place) => place.slug);
if (activityKeys.length !== verified.activity.size) {
  errors.push(
    `activity payloads: ${activityKeys.length} records, manifest has ${verified.activity.size}`,
  );
}
for (const slug of activityKeys) {
  if (!verified.activity.has(slug)) {
    errors.push(`activity payload contains unverified slug ${slug}`);
  }
}
const search = readJson(path.join(ACTIVITY_DIR, "search.json"));
for (const place of search.places ?? []) {
  if (!verified.activity.has(place.s)) {
    errors.push(`activity search contains unverified slug ${place.s}`);
  }
}
const index = readJson(path.join(ACTIVITY_DIR, "index.json"));
for (const slug of Object.keys(index.groups ?? {})) {
  if (!verified.activity.has(slug)) {
    errors.push(`activity index contains unverified slug ${slug}`);
  }
}

const climbingRows = collectCatalogueRows(
  path.join(ROOT, "data", "climbing-spots"),
);
const shippedClimbing = climbingRows.filter((row) =>
  verified.climbing.has(String(row[1])),
);
if (shippedClimbing.length !== verified.climbing.size) {
  errors.push(
    `climbing: ${shippedClimbing.length} gated rows, manifest has ${verified.climbing.size}`,
  );
}
if (shippedClimbing.some((row) => row[10] === 0)) {
  errors.push("climbing: a gated row still has admission audit code 0");
}

const caveRows = collectCatalogueRows(path.join(ROOT, "data", "caves"));
const shippedCaves = caveRows.filter((row) => verified.cave.has(row[19]));
const shippedCaveSystems = new Set(shippedCaves.map((row) => row[19]));
if (shippedCaveSystems.size !== verified.cave.size) {
  errors.push(
    `cave: ${shippedCaveSystems.size} gated systems, manifest has ${verified.cave.size}`,
  );
}

const peakModule = await importBundledModule(
  ROOT,
  "shipped-peaks",
  'export { PEAKS } from "./src/data/catalogue.ts";\n',
);
const peaks = peakModule.PEAKS ?? [];
if (peaks.length !== verified.peak.size) {
  errors.push(
    `peak payload: ${peaks.length} records, manifest has ${verified.peak.size}`,
  );
}
for (const peak of peaks) {
  if (!verified.peak.has(peak.slug)) {
    errors.push(`peak payload contains unverified slug ${peak.slug}`);
  }
}

const report = {
  version: 1,
  generatedAt: new Date().toISOString(),
  command: "npm run verify:shipped",
  manifestGeneratedAt: manifest.generatedAt,
  valid: errors.length === 0,
  errors,
  shipped: {
    activity: activityPlaces.length,
    climbing: shippedClimbing.length,
    cave: shippedCaveSystems.size,
    peak: peaks.length,
    total:
      activityPlaces.length +
      shippedClimbing.length +
      shippedCaveSystems.size +
      peaks.length,
  },
  evidence: {
    definition: manifest.definition,
    everyRecordHasExactSource: errors.every((error) =>
      !error.includes("evidence URL"),
    ),
    everyRecordHasTimestamp: errors.every((error) =>
      !error.includes("timestamp"),
    ),
  },
};
writeJson(REPORT, report);

console.log("Shipped doability gate");
console.log(
  `  ${report.shipped.total.toLocaleString("en-US")} records: ` +
    `${report.shipped.activity.toLocaleString("en-US")} activity, ` +
    `${report.shipped.climbing.toLocaleString("en-US")} climbing, ` +
    `${report.shipped.cave.toLocaleString("en-US")} cave, ` +
    `${report.shipped.peak.toLocaleString("en-US")} peak`,
);
if (errors.length) {
  for (const error of errors.slice(0, 20)) console.error(`  FAIL: ${error}`);
  console.error(`  ${errors.length} gate failure(s); report ${REPORT}`);
  process.exitCode = 1;
} else {
  console.log("  PASS: every shipped record has a positive, recorded source.");
  console.log(`  Report: ${REPORT}`);
}
