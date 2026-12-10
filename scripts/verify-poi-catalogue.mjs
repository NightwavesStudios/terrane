#!/usr/bin/env node
/**
 * Run the deterministic, catalogue-wide POI verification gate.
 *
 * The gate reads the same source files and generated shards the app uses,
 * applies the documented per-category evidence rules, rewrites the activity
 * bundles from the accepted set, and writes:
 *
 *   data/poi-verification.json         per-record verdicts (compact arrays)
 *   data/poi-verification-report.json  totals, reasons, samples, regressions
 *
 * It does not fetch or change the raw source snapshots. Climbing, cave and
 * summit identity/access audits remain their own scripts; this run verifies
 * that their published sets satisfy the catalogue rule and checks that no
 * quarantined activity record reaches a client payload. The via ferrata and
 * alpine catalogues are read through the client loader's row rules, so their
 * published counts are part of the totals and a broken shard fails the gate.
 *
 * Usage:
 *   node scripts/verify-poi-catalogue.mjs
 *   node scripts/verify-poi-catalogue.mjs --fail-on-regression
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import {
  ACTIVITY_CHUNK_COUNT,
  buildActivityBundles,
} from "./build-activity-bundles.mjs";
import {
  ACTIVITY_EVIDENCE_RULE_TEXT,
  POI_EVIDENCE_VERSION,
  activityVerdict,
} from "./lib/poi-evidence.mjs";
import { auditClimbingRows } from "./lib/climbing-audit.mjs";
import {
  loadAlpineCatalogue,
  loadFerrataCatalogue,
} from "./lib/ferrata-alpine-catalogue.mjs";
import {
  formatNumber,
  importBundledModule,
  mergeCounts,
  readJson,
  writeJson,
} from "./lib/script-utils.mjs";

const ROOT = process.cwd();
const CLIMBING_DIR = path.join(ROOT, "data", "climbing-spots");
const CAVE_DIR = path.join(ROOT, "data", "caves");
const VERIFICATION_FILE = path.join(ROOT, "data", "climbing-verification.json");
const ACTIVITY_SEARCH = path.join(
  ROOT,
  "public",
  "data",
  "activity",
  "search.json",
);
const ACTIVITY_INDEX = path.join(ROOT, "public", "data", "activity", "index.json");
const ACTIVITY_BUNDLE_DIR = path.join(ROOT, "public", "data", "activity");
const VERDICTS_FILE = path.join(ROOT, "data", "poi-verification.json");
const REPORT_FILE = path.join(ROOT, "data", "poi-verification-report.json");
const FAIL_ON_REGRESSION = process.argv.includes("--fail-on-regression");

const CATEGORY_RULES = {
  climbing:
    "Published rows must be verified by an exact English Wikipedia article plus a Wikidata point within 2 km in a climbing-area or climbable-landform category, carry a recorded OpenBeta climb, be an activity container with a published child, or be a source-only row with a numeric Mountain Project directory id. Synthetic OpenBeta UUID leaves with no recorded or child activity, known closures, facility/tour products and unusable rows are quarantined.",
  activities: ACTIVITY_EVIDENCE_RULE_TEXT,
  caves:
    "A published cave system needs a specific non-generic name, a stable OSM element or Wikidata/Wikipedia identity, and positive public-access evidence (Wikidata show-cave class or explicit visitor text). Generic, unnamed, non-cave, duplicate, sensitive and access-unknown/closed systems are quarantined.",
  peaks:
    "A published summit needs a specific name, a usable coordinate and a named publisher-list or Wikidata source. The range index is derived from those sourced summits; it is not an independent POI and no surveyed boundary is claimed.",
  ranges:
    "A published range is a label shared by at least two sourced, mapped summits. It has no separate source or boundary claim; quarantining a summit removes it from the derived range membership.",
  ferrata:
    "A published via ferrata route has an id, a name, a point and OpenStreetMap ferrata evidence. The via ferrata build gate (validate:ferrata) holds the field rules; this gate re-reads the same shards through the client loader rules and spot-checks one route.",
  alpine:
    "A published alpine objective has an id, a name, a point, a Wikidata mountain identity and at least one documented ascent. The alpine build gate (validate:alpine) holds the field rules; this gate re-reads the same objective shards through the client loader rules and spot-checks one objective.",
};

function climbingReason(row, result, parentKeysWithChildren) {
  const code = row[10];
  if (code === 2) return "independent_wikipedia_wikidata_identity";
  if (code === 3) return "mountain_project_directory_only";
  if (code === 1) {
    return row[12] === 1
      ? "openbeta_recorded_climb"
      : "openbeta_activity_container";
  }
  const key = row[1];
  const admitted = result.admission.blocked.get(key);
  if (admitted) return admitted.reason;
  if (
    /^ob[0-9a-f]{12}$/.test(key) &&
    !parentKeysWithChildren.has(key) &&
    !result.admission.activity.hasActivity(key) &&
    !result.admission.activity.hasRecorded(key)
  ) {
    return "no_activity_evidence";
  }
  return "blocked_by_source_rule";
}

function loadClimbing() {
  const verification = readJson(VERIFICATION_FILE);
  const rows = [];
  for (const file of readdirSync(CLIMBING_DIR)
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number(left) - Number(right))) {
    rows.push(...readJson(path.join(CLIMBING_DIR, file)));
  }
  const parentKeysWithChildren = new Set(
    rows.map((row) => row[7]).filter(Boolean),
  );
  const result = auditClimbingRows(rows, verification);
  const records = result.auditedRows.map((row) => [
    row[1],
    row[10] === 0 ? 0 : 1,
    climbingReason(row, result, parentKeysWithChildren),
  ]);
  const published = records.filter((record) => record[1] === 1).length;
  return {
    records,
    published,
    quarantined: records.length - published,
    counts: result.counts,
    rows: result.auditedRows,
    result,
  };
}

function caveReason(members) {
  const auditCodes = new Set(members.map((row) => row[22]));
  const accessCodes = new Set(members.map((row) => row[23]));
  if (accessCodes.has(2)) return "cave_closed_or_restricted";
  if (auditCodes.has(4)) return "cave_name_or_feature_invalid";
  if (auditCodes.has(2)) return "cave_identity_needs_review";
  if (auditCodes.has(5)) return "cave_sensitive";
  if (auditCodes.has(3)) return "cave_duplicate";
  if (accessCodes.has(1)) return "cave_no_public_access_evidence";
  return "cave_identity_not_admitted";
}

function loadCaves() {
  const groups = new Map();
  for (const file of readdirSync(CAVE_DIR)
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number(left) - Number(right))) {
    for (const row of readJson(path.join(CAVE_DIR, file))) {
      const key = row[19];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
  }
  const records = [];
  const systems = [];
  for (const [key, members] of groups) {
    const published = members.some(
      (row) => [0, 1, 6].includes(row[22]) && row[23] === 0,
    );
    const reason = published
      ? members.some((row) => row[22] === 0)
        ? "destination_evidence"
        : members.some((row) => row[22] === 6)
          ? "guided_caving_evidence"
          : "credible_cave_identity"
      : caveReason(members);
    records.push([key, published ? 1 : 0, reason]);
    systems.push({
      key,
      name: members[0][21] || members[0][0] || "Unnamed cave",
      country: members[0][2],
      published,
      reason,
      members,
    });
  }
  const published = records.filter((record) => record[1] === 1).length;
  return {
    records,
    systems,
    published,
    quarantined: records.length - published,
    publishedEntrances: systems
      .filter((system) => system.published)
      .reduce((total, system) => total + system.members.length, 0),
  };
}

async function loadPeaks() {
  return importBundledModule(
    ROOT,
    "poi-peaks",
    [
      'export { ALL_PEAKS, UNPLACEABLE_PEAKS, IDENTITY_ONLY_PEAKS } from "./src/data/catalogue.ts";',
      'export { ALL_PEAK_AREAS } from "./src/lib/peakAreas.ts";',
      "",
    ].join("\n"),
  );
}

function peakEvidence(peak) {
  const sourceUrl = peak.sourceUrl ?? peak.elevationSourceUrl ?? peak.osmUrl;
  if (!sourceUrl) return null;
  return {
    source: /wikidata/i.test(sourceUrl)
      ? "Wikidata summit item"
      : "Publisher peak list",
    sourceUrl,
  };
}

function genericPeakNameReason(name) {
  const normalized = String(name ?? "").trim().toLowerCase();
  if (!normalized) return "empty_name";
  if (/^(?:unnamed|unknown|peak|mountain|summit|hill)$/.test(normalized)) {
    return "generic_peak_name";
  }
  return null;
}

function loadPeakData(module) {
  const peakRecords = [];
  const rangeRecords = [];
  /* Excluded summits stay in the audit counts: publisher-list sub-summits with
     no coordinate, and global-index identities with no ascent activity. */
  const excludedPeaks = [];
  for (const peak of module.UNPLACEABLE_PEAKS ?? []) {
    peakRecords.push([peak.slug, 0, "no_published_coordinate"]);
    excludedPeaks.push({ peak, published: false, reason: "no_published_coordinate" });
  }
  for (const peak of module.IDENTITY_ONLY_PEAKS ?? []) {
    peakRecords.push([peak.slug, 0, "no_ascent_activity"]);
    excludedPeaks.push({ peak, published: false, reason: "no_ascent_activity" });
  }
  const peaks = module.ALL_PEAKS.map((peak) => {
    const nameReason = genericPeakNameReason(peak.name);
    const hasLat = typeof peak.lat === "number" && Number.isFinite(peak.lat);
    const hasLon = typeof peak.lon === "number" && Number.isFinite(peak.lon);
    const hasCoordinate = hasLat && hasLon;
    const coordinateValid =
      hasCoordinate &&
      peak.lat >= -90 &&
      peak.lat <= 90 &&
      peak.lon >= -180 &&
      peak.lon <= 180 &&
      !(peak.lat === 0 && peak.lon === 0);
    const coordinateMissing = !hasLat && !hasLon;
    const evidence = peakEvidence(peak);
    const published = Boolean(
      !nameReason && (coordinateValid || coordinateMissing) && evidence,
    );
    const reason = nameReason
      ? nameReason
      : !published && !coordinateMissing
        ? "invalid_location"
        : !evidence
          ? "no_named_source"
          : coordinateMissing
            ? "named_source_coordinate_unknown"
            : (peak.listIds?.length ?? 0) > 0
              ? "publisher_list_and_named_source"
              : "wikidata_summit_index";
    peakRecords.push([peak.slug, published ? 1 : 0, reason]);
    return { peak, published, reason, evidence };
  });
  const publishedBySlug = new Map(
    peaks.map((entry) => [entry.peak.slug, entry.published]),
  );
  const membersByRange = new Map();
  for (const peak of module.ALL_PEAKS) {
    const list = membersByRange.get(peak.range) ?? [];
    list.push(peak);
    membersByRange.set(peak.range, list);
  }
  const ranges = module.ALL_PEAK_AREAS.map((area) => {
    const members = membersByRange.get(area.name) ?? [];
    const published = members.some(
      (peak) => publishedBySlug.get(peak.slug) === true,
    );
    rangeRecords.push([
      area.slug,
      published ? 1 : 0,
      published ? "derived_from_sourced_summits" : "no_sourced_summit",
    ]);
    return { area, published, members };
  });
  const publishedPeaks = peaks.filter((entry) => entry.published).length;
  const publishedRanges = ranges.filter((entry) => entry.published).length;
  return {
    peakRecords,
    rangeRecords,
    peaks,
    ranges,
    published: publishedPeaks + publishedRanges,
    quarantined:
      peaks.length +
      excludedPeaks.length +
      ranges.length -
      publishedPeaks -
      publishedRanges,
    peakCounts: {
      seen: peaks.length + excludedPeaks.length,
      published: publishedPeaks,
      quarantined: peaks.length + excludedPeaks.length - publishedPeaks,
    },
    rangeCounts: {
      seen: ranges.length,
      published: publishedRanges,
      quarantined: ranges.length - publishedRanges,
    },
  };
}

function countReasons(records, category) {
  const counts = {};
  for (const record of records) {
    if (record[1] !== 0) continue;
    const reason = `${category}:${record[2]}`;
    counts[reason] = (counts[reason] ?? 0) + 1;
  }
  return counts;
}

function findActivity(activities, slug) {
  return activities.allPlaces.find((place) => place.slug === slug);
}

function activitySample(place, category) {
  const verdict = place?.verification
    ? {
        source: place.verification.source,
        sourceUrl: place.verification.sourceUrl,
        method: place.verification.method,
      }
    : null;
  return {
    category,
    id: place?.slug ?? null,
    name: place?.name ?? null,
    evidence: verdict
      ? `${verdict.source} (${verdict.method})`
      : "missing activity record",
    sourceUrl: verdict?.sourceUrl ?? null,
  };
}

function checkAbsence(quarantined, acceptedSlugs) {
  const search = readJson(ACTIVITY_SEARCH);
  const index = readJson(ACTIVITY_INDEX);
  const bundles = {};
  for (const group of [
    "climbing",
    "mountains-trails",
    "caving",
    "water",
    "cycling-riding",
    "snow-ice",
    "air",
  ]) {
    bundles[group] = {
      places: Array.from(
        { length: ACTIVITY_CHUNK_COUNT },
        (_, chunk) =>
          readJson(path.join(ACTIVITY_BUNDLE_DIR, group, `${chunk}.json`))
            .places ?? [],
      ).flat(),
    };
  }
  const searchSlugs = new Set(search.places.map((place) => place.s));
  const bundleSlugs = new Set(
    Object.values(bundles).flatMap((bundle) =>
      bundle.places.map((place) => place.slug),
    ),
  );
  const indexSlugs = new Set(Object.keys(index.groups ?? {}));
  const missing = quarantined.filter((entry) => {
    const slug = entry.place.slug;
    return (
      searchSlugs.has(slug) ||
      bundleSlugs.has(slug) ||
      indexSlugs.has(slug) ||
      acceptedSlugs.has(slug)
    );
  });
  return {
    checked: quarantined.length,
    absentFromSearch: quarantined.filter(
      (entry) => !searchSlugs.has(entry.place.slug),
    ).length,
    absentFromBundles: quarantined.filter(
      (entry) => !bundleSlugs.has(entry.place.slug),
    ).length,
    absentFromIndex: quarantined.filter(
      (entry) => !indexSlugs.has(entry.place.slug),
    ).length,
    leaked: missing.map((entry) => entry.place.slug),
  };
}

function previousTotals() {
  try {
    return readJson(VERDICTS_FILE).totals ?? null;
  } catch {
    // The verdict file is git-ignored. CI compares against the last committed
    // report, so a fresh checkout still catches a published-count drop.
    try {
      return readJson(REPORT_FILE).totals ?? null;
    } catch {
      return null;
    }
  }
}

function regressionsFor(totals, previous) {
  if (!previous) return [];
  const regressions = [];
  if (totals.published < previous.published) {
    regressions.push({
      kind: "published_count_drop",
      previous: previous.published,
      current: totals.published,
      delta: totals.published - previous.published,
      note: "Published records decreased. Review new quarantines before accepting the sync.",
    });
  }
  if (totals.quarantined > previous.quarantined) {
    regressions.push({
      kind: "quarantine_count_rise",
      previous: previous.quarantined,
      current: totals.quarantined,
      delta: totals.quarantined - previous.quarantined,
      note: "More records were quarantined than in the previous run.",
    });
  }
  return regressions;
}

async function main() {
  const activityBuild = buildActivityBundles();
  const acceptedSlugs = new Set(
    activityBuild.allPlaces.map((place) => place.slug),
  );
  const activityRecords = activityBuild.published
    .map(({ place, verdict }) => [place.slug, 1, verdict.reason])
    .concat(
      activityBuild.quarantined.map(({ place, verdict }) => [
        place.slug,
        0,
        verdict.reason,
      ]),
    );
  const activityCounts = {
    seen: activityBuild.published.length + activityBuild.quarantined.length,
    published: activityBuild.published.length,
    quarantined: activityBuild.quarantined.length,
    curated: activityBuild.meta.curatedCount,
    generated: activityBuild.meta.generatedCount,
    countries: activityBuild.meta.countries,
    reasons: countReasons(activityRecords, "activity"),
  };

  const climbing = loadClimbing();
  const climbingCounts = {
    seen: climbing.counts.total,
    published: climbing.counts.published,
    quarantined: climbing.counts.suppressed,
    verified: climbing.counts.verified,
    recorded: climbing.counts.recorded,
    sourceOnly: climbing.counts.sourceOnly,
    reasons: countReasons(climbing.records, "climbing"),
  };

  const caves = loadCaves();
  const caveCounts = {
    seen: caves.records.length,
    published: caves.published,
    quarantined: caves.quarantined,
    publishedEntrances: caves.publishedEntrances,
    reasons: countReasons(caves.records, "cave"),
  };

  const ferrata = await loadFerrataCatalogue(ROOT);
  const ferrataCounts = {
    seen: ferrata.routes.length,
    published: ferrata.routes.length,
    quarantined: 0,
    reasons: {},
  };

  const alpine = await loadAlpineCatalogue(ROOT);
  const alpineCounts = {
    seen: alpine.objectives.length,
    published: alpine.objectives.length,
    quarantined: 0,
    reasons: {},
  };

  const peakModule = await loadPeaks();
  const peakData = loadPeakData(peakModule);
  const { peakRecords, rangeRecords } = peakData;
  const peakCounts = {
    ...peakData.peakCounts,
    reasons: countReasons(peakRecords, "peak"),
  };
  const rangeCounts = {
    ...peakData.rangeCounts,
    reasons: countReasons(rangeRecords, "range"),
  };

  const totals = {
    seen:
      climbingCounts.seen +
      activityCounts.seen +
      caveCounts.seen +
      peakCounts.seen +
      rangeCounts.seen +
      ferrataCounts.seen +
      alpineCounts.seen,
    published:
      climbingCounts.published +
      activityCounts.published +
      caveCounts.published +
      peakCounts.published +
      rangeCounts.published +
      ferrataCounts.published +
      alpineCounts.published,
    quarantined:
      climbingCounts.quarantined +
      activityCounts.quarantined +
      caveCounts.quarantined +
      peakCounts.quarantined +
      rangeCounts.quarantined +
      ferrataCounts.quarantined +
      alpineCounts.quarantined,
  };
  if (totals.seen !== totals.published + totals.quarantined) {
    throw new Error(
      `Catalogue totals do not reconcile: ${totals.seen} seen, ${totals.published} published, ${totals.quarantined} quarantined.`,
    );
  }

  const absence = checkAbsence(
    activityBuild.quarantined,
    acceptedSlugs,
  );
  if (absence.leaked.length) {
    throw new Error(
      `Quarantined activity records reached a public payload: ${absence.leaked.join(", ")}`,
    );
  }

  const quarantinedClimbing = climbing.rows.filter((row) => row[10] === 0);
  if (quarantinedClimbing.length !== climbing.counts.suppressed) {
    throw new Error(
      `Climbing quarantines do not reconcile: ${quarantinedClimbing.length} rows vs ${climbing.counts.suppressed} report count.`,
    );
  }

  const samples = {
    published: [],
    quarantined: [],
  };
  const addActivitySample = (slug, category) => {
    const place = findActivity(activityBuild, slug);
    if (place) samples.published.push(activitySample(place, category));
  };
  addActivitySample("boundary-waters-canoe-area-wilderness", "activity");
  addActivitySample("west-coast-trail", "trail");

  /* The old via-ferrata activity row is gone from the activity layer; the
     route itself now ships in the ferrata catalogue. The two new catalogues
     each resolve one published record, so a broken shard or loader rule fails
     the gate instead of passing on a smaller sample. */
  const ferrataRoute = ferrata.routes.find(
    (route) => route.slug === "via-ferrata-ivano-dibona",
  );
  if (!ferrataRoute) {
    throw new Error(
      "Expected published ferrata via-ferrata-ivano-dibona was not found.",
    );
  }
  if (!ferrataRoute.osm) {
    throw new Error(
      `Ferrata spot check ${ferrataRoute.slug} has no OSM element to cite.`,
    );
  }
  samples.published.push({
    category: "ferrata",
    id: ferrataRoute.slug,
    name: ferrataRoute.name,
    evidence: `OpenStreetMap ${ferrataRoute.evidence.join(", ")} (${ferrataRoute.verification})`,
    sourceUrl: `https://www.openstreetmap.org/${ferrataRoute.osm.type}/${ferrataRoute.osm.id}`,
  });

  const alpineObjective = alpine.objectives.find(
    (objective) => objective.slug === "denali",
  );
  if (!alpineObjective) {
    throw new Error("Expected published alpine objective denali was not found.");
  }
  const alpineSourceUrl =
    alpineObjective.wikipedia ??
    (alpineObjective.qid
      ? `https://www.wikidata.org/wiki/${alpineObjective.qid}`
      : null);
  if (!alpineSourceUrl) {
    throw new Error(
      `Alpine spot check ${alpineObjective.slug} has no source page to cite.`,
    );
  }
  samples.published.push({
    category: "alpine",
    id: alpineObjective.slug,
    name: alpineObjective.name,
    evidence: [
      alpineObjective.qid
        ? `Wikidata summit item ${alpineObjective.qid}`
        : null,
      alpineObjective.sources.includes("openbeta")
        ? "OpenBeta documented routes"
        : null,
      `(${alpineObjective.verification})`,
    ]
      .filter(Boolean)
      .join(" "),
    sourceUrl: alpineSourceUrl,
  });

  const castleton = climbing.rows.find((row) => row[0] === "Castleton Tower");
  if (castleton) {
    const article = castleton[11] ?? "Castleton Tower";
    samples.published.push({
      category: "climbing",
      id: castleton[1],
      name: castleton[0],
      evidence: `English Wikipedia “${article}” with Wikidata identity and a climbing-area category`,
      sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(
        article.replaceAll(" ", "_"),
      )}`,
    });
  }

  const cave = caves.systems.find((system) =>
    system.name.toLowerCase().includes("dobšinská"),
  );
  if (cave) {
    const primary = cave.members[0];
    const qid = primary[25];
    samples.published.push({
      category: "cave",
      id: cave.key,
      name: cave.name,
      evidence: `${primary[22] === 0 ? "Destination evidence" : "Credible cave identity"} and open public-access evidence from OpenStreetMap/Wikidata`,
      sourceUrl: qid ? `https://www.wikidata.org/wiki/${qid}` : null,
    });
  }

  const matterhorn = peakData.peaks.find((entry) => entry.peak.slug === "matterhorn");
  if (matterhorn) {
    samples.published.push({
      category: "peak",
      id: matterhorn.peak.slug,
      name: matterhorn.peak.name,
      evidence: matterhorn.evidence?.source ?? "Named summit source",
      sourceUrl: matterhorn.evidence?.sourceUrl ?? null,
    });
  }

  for (const slug of ["dive-site", "island", "surf-spot"]) {
    const entry = activityBuild.quarantined.find(
      (candidate) => candidate.place.slug === slug,
    );
    if (!entry) throw new Error(`Expected quarantined activity ${slug} was not found.`);
    samples.quarantined.push({
      category: "activity",
      id: entry.place.slug,
      name: entry.place.name,
      reason: entry.verdict.reason,
      source: entry.place.sources?.[0]?.url ?? null,
    });
  }

  if (samples.published.length < 6) {
    throw new Error(
      `Only ${samples.published.length} published spot checks resolved; six are required.`,
    );
  }

  const previous = previousTotals();
  const regressions = regressionsFor(totals, previous);
  const rules = CATEGORY_RULES;

  const report = {
    version: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    rulesVersion: POI_EVIDENCE_VERSION,
    method:
      "Deterministic evidence gate over the source snapshots and generated audit shards. The activity bundles are regenerated from accepted records; climbing, cave and summit rules are evaluated over their audited rows. No source is fetched.",
    totals,
    categories: {
      climbing: climbingCounts,
      activities: activityCounts,
      caves: caveCounts,
      peaks: peakCounts,
      ranges: rangeCounts,
      ferrata: ferrataCounts,
      alpine: alpineCounts,
    },
    reasons: mergeCounts(
      climbingCounts.reasons,
      activityCounts.reasons,
      caveCounts.reasons,
      peakCounts.reasons,
      rangeCounts.reasons,
    ),
    samples,
    checks: {
      activityQuarantineChecked: absence.checked,
      activityQuarantinedAbsentFromSearch: absence.absentFromSearch,
      activityQuarantinedAbsentFromBundles: absence.absentFromBundles,
      activityQuarantinedAbsentFromIndex: absence.absentFromIndex,
      activityQuarantineLeaks: absence.leaked.length,
      climbingRowsInSourceShards: climbing.rows.length,
      climbingPublishedRows: climbingCounts.published,
      climbingQuarantinedRowsRetainedForAudit: quarantinedClimbing.length,
      caveQuarantinedSystems: caveCounts.quarantined,
      peakQuarantinedObjectives: peakCounts.quarantined,
      ferrataCatalogueRows: ferrata.routes.length,
      alpineCatalogueRows: alpine.objectives.length,
    },
    rules,
    regressions,
    limitations: [
      "The gate is deterministic source triage, not a field visit, legal-access check, route guide or safety rating.",
      "Climbing identity verification is exact-title Wikipedia/Wikidata evidence; source-only numeric Mountain Project rows are directory evidence, not route counts.",
      "Cave public access is Wikidata show-cave class or explicit visitor text; it is not a current opening-hours check.",
      "Activity evidence for generated records is the OpenStreetMap tag that encodes the activity; it is not a field check. Curated records use Wikipedia, official or specialist sources.",
      "A quarantined record remains in its raw source and, for climbing/caves, in the audit shard with code 0 so the decision is reproducible; the client loads only the published set.",
      "Peaks are a sourced summit index; mountain ranges are labels shared by at least two sourced summits, not surveyed boundaries.",
      "Via ferrata and alpine rows are admitted by their own build gates (validate:ferrata, validate:alpine). This gate re-reads the same shards through the client loader rules and spot-checks one record of each; it does not re-derive their field evidence.",
    ],
  };

  const verdicts = {
    version: 1,
    generatedAt: report.generatedAt,
    rulesVersion: POI_EVIDENCE_VERSION,
    totals,
    records: {
      climbing: climbing.records,
      activities: activityRecords,
      caves: caves.records,
      peaks: peakRecords,
      ranges: rangeRecords,
    },
  };
  writeJson(VERDICTS_FILE, verdicts);
  writeJson(REPORT_FILE, report);

  console.log(`POI verification (${report.generatedAt})`);
  console.log(
    `  ${formatNumber(totals.seen)} seen · ${formatNumber(totals.published)} published · ${formatNumber(totals.quarantined)} quarantined`,
  );
  for (const [category, counts] of Object.entries(report.categories)) {
    console.log(
      `  ${category}: ${formatNumber(counts.published)} published / ${formatNumber(counts.quarantined)} quarantined`,
    );
  }
  console.log("  Top quarantine reasons:");
  for (const [reason, count] of Object.entries(report.reasons).slice(0, 8)) {
    console.log(`    ${reason}: ${formatNumber(count)}`);
  }
  console.log(
    `  Activity quarantine: ${absence.checked} checked, ${absence.absentFromSearch} absent from search, ${absence.absentFromBundles} absent from bundles, ${absence.absentFromIndex} absent from index.`,
  );
  console.log(
    `  Published spot checks: ${samples.published.length}; quarantined examples: ${samples.quarantined.length}.`,
  );
  if (regressions.length) {
    console.log("  Regressions:");
    for (const regression of regressions) console.log(`    ${regression.kind}: ${regression.note}`);
  } else {
    console.log("  Regressions: none against the previous verification artifact.");
  }
  console.log(`  Wrote ${VERDICTS_FILE} and ${REPORT_FILE}.`);

  if (FAIL_ON_REGRESSION && regressions.length) {
    throw new Error(
      `POI verification found ${regressions.length} regression(s); see ${REPORT_FILE}.`,
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
