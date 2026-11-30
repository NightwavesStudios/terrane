/**
 * Build the experience index from existing published records.
 *
 * Promotion is deterministic and auditable: every source record either becomes
 * an experience, stays supporting geography, or is rejected as unqualified.
 * The generated index is what discovery loads; places remain canonical.
 *
 *   node scripts/build-experiences.mjs
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";

const GENERATED_AT = "2026-11-30";
const INDEX_FILE = "data/experiences/0.json";
const REPORT_FILE = "data/experience-audit-report.json";
const META_FILE = "src/data/experiencesMeta.ts";

const SPOT_KINDS = {
  a: "area",
  c: "crag",
  b: "boulder_area",
};

const VISITOR_FIELDS = [
  ["website", "Website"],
  ["wikipedia", "Wikipedia"],
  ["wikidata", "Wikidata"],
  ["operator", "Operator"],
  ["openingHours", "Opening hours"],
  ["phone", "Phone"],
  ["address", "Address"],
  ["wheelchair", "Wheelchair access"],
  ["capacity", "Capacity"],
];

async function loadProjectModules() {
  const server = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const [catalogue, promotion, slugifyModule, experienceModel] =
      await Promise.all([
        server.ssrLoadModule("/src/data/catalogue.ts"),
        server.ssrLoadModule("/src/lib/experiencePromotion.ts"),
        server.ssrLoadModule("/src/lib/slugify.ts"),
        server.ssrLoadModule("/src/lib/experienceModel.ts"),
      ]);
    return {
      catalogue,
      promotion,
      experienceModel,
      slugify: slugifyModule.slugify,
    };
  } finally {
    await server.close();
  }
}

async function readJsonDir(directory) {
  const files = (await readdir(directory))
    .filter((file) => /^\d+\.json$/.test(file))
    .sort((a, b) => Number(a) - Number(b));
  const rows = [];
  for (const file of files) {
    const contents = await readFile(path.join(directory, file), "utf8");
    rows.push(...JSON.parse(contents));
  }
  return rows;
}

function climbingSpots(rows, slugify) {
  return rows.map((row) => {
    const [
      name,
      key,
      country,
      region,
      lat,
      lon,
      kindCode,
      parentKey,
      childBuckets,
      disciplines,
    ] = row;
    return {
      key,
      slug: `${slugify(name)}-${key}`,
      name,
      country,
      region,
      lat: typeof lat === "number" ? lat : null,
      lon: typeof lon === "number" ? lon : null,
      kind: SPOT_KINDS[kindCode] ?? "crag",
      parentKey: parentKey ?? null,
      childBuckets: Array.isArray(childBuckets) ? childBuckets : [],
      disciplines: (Array.isArray(disciplines) ? disciplines : []).map(
        ([id, count]) => ({ id, count }),
      ),
      mountainProjectId: null,
    };
  });
}

function caveSystems(rows, slugify) {
  const systems = new Map();

  for (const row of rows) {
    const [
      name,
      key,
      country,
      lat,
      lon,
      elevationM,
      description,
      altNames,
      website,
      wikipedia,
      wikidata,
      osmType,
      osmId,
      operator,
      openingHours,
      phone,
      address,
      wheelchair,
      capacity,
      systemKey,
      systemBuckets,
      systemName,
      auditCode,
    ] = row;

    let system = systems.get(systemKey);
    if (!system) {
      system = {
        systemKey,
        systemName: systemName || name,
        name,
        country,
        lat: typeof lat === "number" ? lat : Number.NaN,
        lon: typeof lon === "number" ? lon : Number.NaN,
        auditCode: typeof auditCode === "number" ? auditCode : 5,
        visitorSignals: new Set(),
        entranceNames: [],
      };
      systems.set(systemKey, system);
    }

    system.auditCode = Math.min(system.auditCode, auditCode ?? 5);
    if (Array.isArray(systemBuckets)) {
      system.systemBuckets = systemBuckets;
    }
    if (!system.systemName && systemName) system.systemName = systemName;
    if (name && !system.entranceNames.includes(name)) {
      system.entranceNames.push(name);
    }

    const values = {
      website,
      wikipedia,
      wikidata,
      operator,
      openingHours,
      phone,
      address,
      wheelchair,
      capacity,
    };
    for (const [field, label] of VISITOR_FIELDS) {
      const value = values[field];
      if (value !== null && value !== undefined && String(value).trim()) {
        system.visitorSignals.add(label);
      }
    }
  }

  return [...systems.values()]
    .map((system) => ({
      ...system,
      slug: `${slugify(system.systemName || system.name)}-${system.systemKey}`,
      visitorSignals: [...system.visitorSignals],
    }))
    .sort((a, b) => a.systemKey.localeCompare(b.systemKey));
}

function peaks(catalogue) {
  return catalogue.PEAKS.map((peak) => ({
    slug: peak.slug,
    name: peak.name,
    elevationM: peak.elevationM,
    lat: peak.lat,
    lon: peak.lon,
    range: peak.range,
    listIds: peak.listIds,
    sourceUrl: peak.sourceUrl,
  }));
}

function routes(catalogue) {
  const tensleep = catalogue.PLACES.find(
    (place) => place.slug === "tensleep-canyon",
  );
  const region = tensleep?.region ?? "Wyoming";
  return catalogue.ROUTE_OBJECTIVES.filter(
    (objective) => objective.placeSlug === tensleep?.slug,
  ).map((objective) => ({
    slug: objective.slug,
    name: objective.name,
    grade: objective.grade,
    wall:
      typeof objective.facts?.wall === "string"
        ? objective.facts.wall
        : undefined,
    area:
      typeof objective.facts?.climbingArea === "string"
        ? objective.facts.climbingArea
        : undefined,
    activity: "rock_climbing",
    lat: tensleep?.lat ?? Number.NaN,
    lon: tensleep?.lon ?? Number.NaN,
    region,
    canonicalUrl: `/places/${objective.placeSlug}`,
    placeId: objective.placeSlug,
    sourceUrl: objective.sources?.[0]?.sourceUrl,
    sourceLabel: objective.sources?.[0]?.label,
    sourceLicense: objective.sources?.[0]?.license,
  }));
}

function summarize(results) {
  const counts = {
    total: results.length,
    experiences: 0,
    supporting: 0,
    unqualified: 0,
    reasons: {},
  };
  for (const result of results) {
    if (result.role === "experience") counts.experiences += 1;
    else counts[result.role] += 1;
    const key = `${result.role}: ${result.reason}`;
    counts.reasons[key] = (counts.reasons[key] ?? 0) + 1;
  }
  return counts;
}

function countBy(entries, key) {
  const counts = {};
  for (const entry of entries) {
    const values = key(entry);
    for (const value of Array.isArray(values) ? values : [values]) {
      counts[value] = (counts[value] ?? 0) + 1;
    }
  }
  return counts;
}

async function main() {
  const { catalogue, promotion, experienceModel, slugify } =
    await loadProjectModules();
  const [climbingRows, caveRows] = await Promise.all([
    readJsonDir("data/climbing-spots"),
    readJsonDir("data/caves"),
  ]);

  const climbing = climbingSpots(climbingRows, slugify).map((spot) => ({
    ...spot,
    mountainProjectId:
      spot.key && /^mp-/.test(spot.key) ? spot.key.slice(3) : null,
  }));
  const caves = caveSystems(caveRows, slugify);
  const peakRows = peaks(catalogue);
  const routeRows = routes(catalogue);

  const climbingResults = climbing.map(promotion.promoteClimbingSpot);
  const peakResults = peakRows.map(promotion.promotePeak);
  const caveResults = caves.map(promotion.promoteCave);
  const routeResults = routeRows.map(promotion.promoteRoute);

  const allResults = [
    ...climbingResults,
    ...peakResults,
    ...caveResults,
    ...routeResults,
  ];

  const validationFailures = [];
  let recordsValidated = 0;
  for (const result of allResults) {
    if (result.role !== "experience") continue;
    if (!result.record) {
      validationFailures.push({
        id: result.entry?.id ?? "missing",
        issues: ["experience result has no full record"],
      });
      continue;
    }
    recordsValidated += 1;
    const issues = experienceModel.validateExperience(result.record);
    if (issues.length) {
      validationFailures.push({
        id: result.record.id,
        issues: issues.map((issue) => issue.code),
      });
    }
  }
  if (validationFailures.length) {
    throw new Error(
      `Experience publication gate failed for ${validationFailures.length} records: ${JSON.stringify(
        validationFailures.slice(0, 5),
      )}`,
    );
  }

  const seen = new Map();
  let duplicates = 0;
  for (const result of allResults) {
    const entry = result.entry;
    if (!entry) continue;
    if (seen.has(entry.id)) {
      duplicates += 1;
      continue;
    }
    seen.set(entry.id, entry);
  }

  const entries = [...seen.values()].sort(
    (a, b) =>
      a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id),
  );

  const byType = countBy(entries, (entry) => entry.type);
  const byActivity = countBy(entries, (entry) => entry.activities);
  const byCountry = countBy(entries, (entry) => entry.country);
  const byPlaceKind = countBy(entries, (entry) => entry.placeKind);

  const report = {
    generatedAt: GENERATED_AT,
    contract:
      "Experiences are promotions of existing places. A supporting or unqualified result is a deliberate exclusion, not a missing record.",
    sources: {
      climbing: summarize(climbingResults),
      peaks: summarize(peakResults),
      caves: summarize(caveResults),
      routes: summarize(routeResults),
    },
    published: {
      total: entries.length,
      duplicatesDropped: duplicates,
      recordsValidated,
      validationFailures: 0,
      byType,
      byActivity,
      byCountry,
      byPlaceKind,
    },
    sample: entries.slice(0, 30),
    limitations: [
      "Climbing, cave and route promotion is sourced from existing Terrane records only; no new USFS, RIDB, NPS, UNESCO, Ramsar or Wild and Scenic source was imported in this phase.",
      "Crag and area points are destination coordinates, not route lines.",
      "Cave visits require destination evidence and a visitor-facing signal; mapped entrances alone stay supporting.",
      "Summit objectives are recognised list peaks with coordinates; the approach is not claimed as a hike.",
      "Route objectives point at the wall because the source inventory does not publish route lines.",
      "No experience has been field-verified. Source-audited records are source-supported, not human-reviewed per record.",
      "No popularity, rating or user-review signal is used in ranking.",
    ],
  };

  const meta = {
    generatedAt: GENERATED_AT,
    count: entries.length,
    bucketCount: 1,
    byType,
    byActivity,
    note: "Generated by scripts/build-experiences.mjs. Do not edit the index by hand.",
  };

  await mkdir("data/experiences", { recursive: true });
  await writeFile(INDEX_FILE, JSON.stringify(entries));
  await writeFile(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(
    META_FILE,
    `/** Generated by scripts/build-experiences.mjs. Do not edit by hand. */\nexport const EXPERIENCES_META = ${JSON.stringify(
      meta,
      null,
      2,
    )} as const;\n`,
  );

  console.log(
    `Experiences: ${entries.length} published from ${allResults.length} source records`,
  );
  for (const [source, counts] of Object.entries(report.sources)) {
    console.log(
      `  ${source}: ${counts.experiences} experience / ${counts.supporting} supporting / ${counts.unqualified} unqualified`,
    );
  }
  console.log(`Wrote ${INDEX_FILE}, ${REPORT_FILE}, ${META_FILE}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
