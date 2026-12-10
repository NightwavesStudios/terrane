#!/usr/bin/env node
/**
 * Validate the POI payloads the app actually ships and write the publish
 * report.
 *
 * Unlike `verify-poi-catalogue.mjs`, which audits the source snapshots, this
 * run reads the client artifacts: the seven activity bundles, the climbing and
 * cave shards, and the compiled peak catalogue. It fails loudly when a shipped
 * record is malformed, unplaceable, duplicated, has no activity type or has no
 * resolvable source citation.
 *
 * Usage:
 *   node scripts/validate-published-pois.mjs
 *   npm run publish:pois
 */
import path from "node:path";
import process from "node:process";
import {
  formatNumber,
  readJson,
  writeJson,
} from "./lib/script-utils.mjs";
import { validatePublishedCatalogue } from "./lib/published-pois.mjs";

const ROOT = process.cwd();
const REPORT_FILE = path.join(ROOT, "data", "poi-publish-report.json");
const VERIFICATION_FILE = path.join(ROOT, "data", "poi-verification-report.json");
const DOABILITY_FILE = path.join(ROOT, "data", "poi-doability-report.json");

const SOURCE_DEFINITIONS = [
  {
    category: "climbing",
    family: "climbing",
    id: "openbeta-climbing",
    label: "OpenBeta climbing areas",
    datasetUrl: "https://openbeta.io",
    citation: "Exact Mountain Project area page, OpenBeta area page, or exact Wikipedia article",
  },
  {
    category: "activities",
    family: "activity",
    id: "activity-places",
    label: "Curated places and OpenStreetMap activity features",
    datasetUrl: "https://www.openstreetmap.org",
    citation: "Per-record Wikipedia, OpenStreetMap, Wikidata, operator or land-manager URL",
  },
  {
    category: "caves",
    family: "cave",
    id: "cave-world-map",
    label: "Cave World Map / OpenStreetMap entrances",
    datasetUrl: "https://caveworldmap.com",
    citation: "OSM element id, Wikipedia article, Wikidata item, operator website or access Wikidata item",
  },
  {
    category: "peaks",
    family: "peak",
    id: "publisher-rosters-wikidata",
    label: "Publisher summit rosters and Wikidata summit items",
    datasetUrl: "https://www.wikidata.org",
    citation: "Publisher roster source URL, elevation source or OSM/Wikidata record",
  },
];

function optionalJson(file) {
  try {
    return readJson(file);
  } catch {
    return null;
  }
}

function prefixedReasons(reasons, prefix) {
  return Object.fromEntries(
    Object.entries(reasons)
      .filter(([reason]) => reason.startsWith(`${prefix}:`))
      .map(([reason, count]) => [reason.slice(prefix.length + 1), count])
      .sort((left, right) => right[1] - left[1]),
  );
}

/** Merge the source audit report and the payload validation into one artifact. */
export function buildPublishReport({
  validation,
  verification,
  doability,
  generatedAt,
}) {
  const categories = verification?.categories ?? {};
  const reasons = verification?.reasons ?? {};
  const doabilityCategories = doability?.categories ?? {};

  const sources = SOURCE_DEFINITIONS.map((definition) => {
    const counts = categories[definition.category] ?? {
      seen: null,
      published: null,
      quarantined: null,
    };
    const family = validation.families[definition.family];
    return {
      id: definition.id,
      label: definition.label,
      datasetUrl: definition.datasetUrl,
      citation: definition.citation,
      fetched: counts.seen,
      accepted: counts.published,
      rejected: counts.quarantined,
      acceptedRecords: family?.checked ?? null,
      verified: doabilityCategories[definition.category]?.verified ?? null,
      reasons: prefixedReasons(reasons, definition.family),
    };
  });

  const climbingReasons = prefixedReasons(reasons, "climbing");
  const activitySources = Object.entries(
    validation.families.activity.citations ?? {},
  )
    .map(([label, accepted]) => ({ label, accepted }))
    .sort((left, right) => right.accepted - left.accepted);

  return {
    version: 1,
    generatedAt,
    command: "npm run publish:pois",
    rules: {
      identity:
        "Every shipped record needs a non-empty id and name, a known activity type, finite in-range coordinates that are not 0,0, a recorded verification method and source, and at least one resolvable public source page. A bare dataset id is not a citation.",
      duplicates:
        "An id may appear once; the same normalized name at the same point may not ship twice.",
      exceptions: {
        hierarchyContainer:
          "An OpenBeta hierarchy node with published children is a browse node, not a destination; it may lack a coordinate and is counted separately.",
        unplaceablePeak:
          "A publisher-roster sub-summit with no published coordinate is kept out of the shipped peak catalogue and counted as rejected.",
      },
      citationKinds:
        "Every shipped record cites an exact page: an activity place its Wikipedia, OpenStreetMap, Wikidata, operator or land-manager URL; a climbing row its Mountain Project area page, exact OpenBeta area page, or exact Wikipedia article; a cave its OSM element, Wikipedia article or Wikidata item; a summit its publisher list, elevation source or OSM/Wikidata record. A row with no such page is quarantined.",
    },
    validation: {
      valid: validation.valid,
      recordsChecked: validation.counts.recordsChecked,
      placeablePois: validation.counts.placeablePois,
      hierarchyContainers: validation.counts.hierarchyContainers,
      excludedUnplaceablePeaks: validation.counts.excludedUnplaceablePeaks,
      errorCount: validation.errors.length,
      errors: validation.errors.slice(0, 50),
      families: Object.fromEntries(
        Object.entries(validation.families).map(([family, result]) => [
          family,
          {
            checked: result.checked,
            errors: result.errors.length,
            errorCodes: Object.fromEntries(
              Object.entries(
                result.errors.reduce((counts, failure) => {
                  counts[failure.code] = (counts[failure.code] ?? 0) + 1;
                  return counts;
                }, {}),
              ).sort((left, right) => right[1] - left[1]),
            ),
            exceptions: result.exceptions,
          },
        ]),
      ),
    },
    totals: {
      publishedRecords: validation.counts.recordsChecked,
      placeablePois: validation.counts.placeablePois,
      exactUrlCitations: validation.counts.exactUrlCitations,
      openBetaAreaCitations: validation.counts.openBetaAreaCitations,
      excludedNoSourceUrl: climbingReasons.no_source_url ?? 0,
      doabilityVerified: doability?.totals?.verified ?? null,
      doabilityCheckedAt: doability?.generatedAt ?? null,
    },
    sources,
    activitySources,
  };
}

async function main() {
  const validation = await validatePublishedCatalogue(ROOT);
  const verification = optionalJson(VERIFICATION_FILE);
  const doability = optionalJson(DOABILITY_FILE);
  const report = buildPublishReport({
    validation,
    verification,
    doability,
    generatedAt: new Date().toISOString(),
  });
  writeJson(REPORT_FILE, report);

  console.log(`Published POI validation (${report.generatedAt.slice(0, 10)})`);
  for (const [family, result] of Object.entries(validation.families)) {
    const exceptions = result.exceptions
      .map((exception) => `${formatNumber(exception.count)} ${exception.code}`)
      .join(", ");
    console.log(
      `  ${family}: ${formatNumber(result.checked)} checked · ` +
        `${formatNumber(result.errors.length)} invalid` +
        (exceptions ? ` · ${exceptions}` : ""),
    );
  }
  console.log(
    `  ${formatNumber(validation.counts.publishedRecords)} shipped records · ` +
      `${formatNumber(validation.counts.placeablePois)} placeable POIs · ` +
      `${formatNumber(validation.counts.exactUrlCitations)} exact source-page citations · ` +
      `${formatNumber(validation.counts.openBetaAreaCitations)} OpenBeta area pages`,
  );

  if (validation.errors.length) {
    console.error(`\n${validation.errors.length} shipped POI rule failure(s):`);
    for (const failure of validation.errors.slice(0, 20)) {
      console.error(
        `  ${failure.family} ${failure.id}: ${failure.code}` +
          (failure.detail ? ` (${failure.detail})` : ""),
      );
    }
    if (validation.errors.length > 20) {
      console.error(`  … ${validation.errors.length - 20} more in ${REPORT_FILE}`);
    }
    console.error(`\nReport: ${REPORT_FILE}`);
    process.exitCode = 1;
    return;
  }

  console.log(`  Report: ${REPORT_FILE}`);
}

const isMain = process.argv[1] && process.argv[1].endsWith("validate-published-pois.mjs");
if (isMain) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
