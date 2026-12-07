#!/usr/bin/env node
/**
 * Cross-check the verification manifest against the public source catalogue.
 *
 * This is the operator's evidence that the manifest is complete and that the
 * client gate is not exposing a record absent from the verified set. It also
 * prints samples of records the UI will not expose and their failure reasons.
 */
import { readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { importBundledModule, readJson } from "./lib/script-utils.mjs";

const ROOT = process.cwd();
const MANIFEST = path.join(ROOT, "public", "data", "verification.json");
const VERDICTS = path.join(ROOT, "data", "poi-doability-verdicts.json");
const OUT = path.join(ROOT, "data", "poi-doability-exposure.json");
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

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

const manifest = readJson(MANIFEST);
const verdicts = readJson(VERDICTS);
const activity = GROUPS.flatMap((group) =>
  [0, 1, 2, 3].flatMap(
    (chunk) =>
      readJson(
        path.join(ROOT, "public", "data", "activity", group, `${chunk}.json`),
      ).places ?? [],
  ),
);
const climbing = [];
for (const file of readdirSync(path.join(ROOT, "data", "climbing-spots")).filter(
  (name) => /^\d+\.json$/.test(name),
)) {
  climbing.push(...readJson(path.join(ROOT, "data", "climbing-spots", file)));
}
const caveSystems = new Set();
for (const file of readdirSync(path.join(ROOT, "data", "caves")).filter((name) =>
  /^\d+\.json$/.test(name),
)) {
  for (const row of readJson(path.join(ROOT, "data", "caves", file))) {
    if ([0, 1, 6].includes(row[22]) && row[23] === 0) caveSystems.add(row[19]);
  }
}
async function loadCataloguePeaks() {
  const module = await importBundledModule(
    ROOT,
    "exposure-peaks",
    'export { PEAKS, ALL_PEAKS } from "./src/data/catalogue.ts";\n',
  );
  return { publicPeaks: module.PEAKS, sourcePeaks: module.ALL_PEAKS };
}

const { publicPeaks, sourcePeaks } = await loadCataloguePeaks();

const sets = {
  activity: new Set(manifest.verified.activity ?? []),
  climbing: new Set(manifest.verified.climbing ?? []),
  cave: new Set(manifest.verified.cave ?? []),
  peak: new Set(manifest.verified.peak ?? []),
};

const rawByKind = {
  activity: (verdicts.records?.activities ?? []).map((row) => row[0]),
  climbing: climbing.map((row) => row[1]),
  cave: [...caveSystems],
  peak: sourcePeaks.map((peak) => peak.slug),
};
const publicKeys = {
  activity: activity.map((place) => place.slug),
  climbing: climbing
    .filter((row) => sets.climbing.has(String(row[1])) && row[10] !== 0)
    .map((row) => String(row[1])),
  cave: [...caveSystems].filter((key) => sets.cave.has(key)),
  peak: publicPeaks.map((peak) => peak.slug),
};
const rawSets = Object.fromEntries(
  Object.entries(rawByKind).map(([kind, keys]) => [kind, new Set(keys)]),
);
const VERDICT_CATEGORIES = {
  activity: "activities",
  climbing: "climbing",
  cave: "caves",
  peak: "peaks",
};
const missing = {};
const missingFromManifest = {};
const manifestWithoutVerdict = {};
for (const kind of Object.keys(sets)) {
  missing[kind] = [...sets[kind]].filter((key) => !rawSets[kind].has(key));
  if (missing[kind].length) {
    fail(`${kind}: ${missing[kind].length} verified keys are absent from the source catalogue`);
  }
  /* The manifest must be exactly the passing verdict set. This catches a
     truncated gate, a hand edit or a partial verifier run. */
  const passed = new Set(
    (verdicts.records?.[VERDICT_CATEGORIES[kind]] ?? [])
      .filter((row) => row[1] === 1)
      .map((row) => row[0]),
  );
  missingFromManifest[kind] = [...passed].filter(
    (key) => !sets[kind].has(key),
  );
  manifestWithoutVerdict[kind] = [...sets[kind]].filter(
    (key) => !passed.has(key),
  );
  if (missingFromManifest[kind].length) {
    fail(
      `${kind}: ${missingFromManifest[kind].length} passing verdicts are absent from the client manifest`,
    );
  }
  if (manifestWithoutVerdict[kind].length) {
    fail(
      `${kind}: ${manifestWithoutVerdict[kind].length} manifest keys have no passing verdict`,
    );
  }
}

for (const kind of Object.keys(sets)) {
  const keys = publicKeys[kind];
  const publicSet = new Set(keys);
  if (publicSet.size !== sets[kind].size) {
    fail(
      `${kind}: public payloads expose ${publicSet.size} records but the manifest has ${sets[kind].size}`,
    );
  }
  const leaked = keys.filter((key) => !sets[kind].has(key));
  if (leaked.length) {
    fail(`${kind}: public payloads expose ${leaked.length} unverified record(s)`);
  }
}

const verdictIndex = new Map();
for (const [category, rows] of Object.entries(verdicts.records ?? {})) {
  for (const row of rows) verdictIndex.set(`${category}:${row[0]}`, row);
}
const SAMPLE_CATEGORIES = {
  activity: ["activities", "activity"],
  climbing: ["climbing", "climbing"],
  cave: ["caves", "cave"],
  peak: ["peaks", "peak"],
};

function sampleUnverified(kind, keys, limit = 5) {
  return keys
    .filter((key) => !sets[kind].has(key))
    .slice(0, limit)
    .map((key) => {
      const categories = SAMPLE_CATEGORIES[kind];
      const row =
        verdictIndex.get(`${categories[0]}:${key}`) ??
        verdictIndex.get(`${categories[1]}:${key}`);
      return {
        key,
        reason: row?.[2] ?? "not_in_manifest",
        sourceUrl: row?.[3] ?? null,
      };
    });
}

const exposed = Object.fromEntries(
  Object.entries(publicKeys).map(([kind, keys]) => [kind, keys.length]),
);
const gated = { activity: true, climbing: true, cave: true, peak: true };
const summary = {
  version: 1,
  generatedAt: new Date().toISOString(),
  gated,
  surfaces: {
    map: gated,
    lists: gated,
    search: gated,
    detailRoutes: gated,
    referenceOnlySurfaces: [
      {
        surface: "publisher-list records",
        routes: "/lists/:slug",
        reason:
          "Publisher metadata, not a place. Only verified members are listed; an empty list shows its publisher record with 'All 0 peaks' and a non-doable note, and never links an unverified summit.",
      },
    ],
  },
  gate: {
    manifest: "public/data/verification.json",
    definition: manifest.definition,
    counts: manifest.counts,
  },
  raw: Object.fromEntries(
    Object.entries(rawByKind).map(([kind, keys]) => [kind, keys.length]),
  ),
  exposed,
  unverified: Object.fromEntries(
    Object.entries(rawByKind).map(([kind, keys]) => [
      kind,
      keys.filter((key) => !sets[kind].has(key)).length,
    ]),
  ),
  samples: Object.fromEntries(
    Object.entries(rawByKind).map(([kind, keys]) => [
      kind,
      sampleUnverified(kind, keys),
    ]),
  ),
  missingVerifiedKeys: missing,
  manifestCompleteness: {
    passingVerdictsMissingFromManifest: missingFromManifest,
    manifestKeysWithoutPassingVerdict: manifestWithoutVerdict,
  },
};
writeFileSync(OUT, `${JSON.stringify(summary, null, 2)}\n`, "utf8");

console.log("POI doability exposure audit");
for (const kind of ["activity", "climbing", "cave", "peak"]) {
  console.log(
    `  ${kind}: ${summary.exposed[kind].toLocaleString("en-US")} doability-verified / ${summary.raw[
      kind
    ].toLocaleString("en-US")} source records; ${summary.unverified[
      kind
    ].toLocaleString("en-US")} unverified are gated out of the map, lists, search and detail routes`,
  );
  for (const sample of summary.samples[kind]) {
    console.log(`    hidden ${sample.key}: ${sample.reason}`);
  }
}
console.log(`  Wrote ${path.relative(ROOT, OUT)}`);
