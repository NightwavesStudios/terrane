#!/usr/bin/env node
/**
 * Audit the activity layer: hand-curated records plus the sourced OpenStreetMap
 * expansion.
 *
 * This is deliberately not a bulk importer. It checks that every published
 * activity record has an identity, a coordinate, an activity, a public source,
 * a checked date and an access caveat, and that no facility/tour-product name
 * slipped into either file. Set SKIP_SOURCE_CHECK=1 for a fast structure-only
 * pass while editing.
 */
import { existsSync, readFileSync } from "node:fs";
import process from "node:process";
import { checkActivitySources } from "./lib/activity-source-check.mjs";
import { facilityNameReason } from "./lib/activity-name-rules.mjs";
import { activityVerdict } from "./lib/poi-evidence.mjs";

const ADVENTURE_FILE = "data/activity-adventure-projects.json";
const FILES = [
  "data/activity-places.json",
  ...(existsSync(ADVENTURE_FILE) ? [ADVENTURE_FILE] : []),
  "data/activity-osm-places.json",
];
const ACTIVITIES = [
  "kayaking",
  "bikepacking",
  "canoeing",
  "whitewater",
  "rafting",
  "stand-up-paddleboarding",
  "tubing",
  "surfing",
  "scuba-diving",
  "freediving",
  "snorkeling",
  "open-water-swimming",
  "canyoning",
  "hiking",
  "trekking",
  "backpacking",
  "scrambling",
  "mountaineering",
  "trail-running",
  "alpine-skiing",
  "backcountry-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "snowshoeing",
  "sledding",
  "horse-riding",
  "mountain-biking",
  "cycling",
  "road-cycling",
  "gravel-cycling",
  "via-ferrata",
  "paragliding",
  "hang-gliding",
];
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
const ACTIVITY_GROUPS = {
  kayaking: "paddling",
  canoeing: "paddling",
  whitewater: "paddling",
  rafting: "paddling",
  "stand-up-paddleboarding": "paddling",
  tubing: "paddling",
  surfing: "water",
  "scuba-diving": "water",
  freediving: "water",
  snorkeling: "water",
  "open-water-swimming": "water",
  canyoning: "water",
  hiking: "mountains-trails",
  trekking: "mountains-trails",
  backpacking: "mountains-trails",
  scrambling: "mountains-trails",
  mountaineering: "mountains-trails",
  "trail-running": "mountains-trails",
  "alpine-skiing": "snow-ice",
  "backcountry-skiing": "snow-ice",
  snowboarding: "snow-ice",
  "ski-touring": "snow-ice",
  "cross-country-skiing": "snow-ice",
  snowshoeing: "snow-ice",
  sledding: "snow-ice",
  "horse-riding": "cycling-riding",
  "bikepacking": "cycling-riding",
  "mountain-biking": "cycling-riding",
  cycling: "cycling-riding",
  "road-cycling": "cycling-riding",
  "gravel-cycling": "cycling-riding",
  "via-ferrata": "climbing",
  paragliding: "air",
  "hang-gliding": "air",
};
/* Activities with an established collection history must stay substantial.
   A newly sourced discipline is allowed to be small as long as every record
   has a primary membership; a zero is a documented gap, not a failure. */
const ESTABLISHED_ACTIVITIES = new Set([
  "kayaking",
  "whitewater",
  "tubing",
  "surfing",
  "scuba-diving",
  "hiking",
  "backpacking",
  "alpine-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "snowshoeing",
  "sledding",
  "horse-riding",
  "mountain-biking",
  "cycling",
  "via-ferrata",
]);
const CLOSURE_WORDS = /\b(closed|closure|private property|no access|no climbing|keep out)\b/i;
const NUMERIC_NAME = /^(?:\d+(?:[.,]\d+)?|\d+(?:[-\s]\d+)*)$/;

function normalizedName(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function nameVariants(value) {
  const normalized = normalizedName(value);
  const withoutParenthetical = normalized.replace(/\s*\([^)]*\)\s*$/g, "").trim();
  const withoutTrailingType = withoutParenthetical
    .replace(/\b(?:beach|trail|route|river|falls|park|creek|lake|mountain|peak)$/g, "")
    .trim();
  return new Set([normalized, withoutParenthetical, withoutTrailingType].filter(Boolean));
}

const issues = [];
const counts = Object.fromEntries(ACTIVITIES.map((id) => [id, 0]));
const primaryCounts = Object.fromEntries(ACTIVITIES.map((id) => [id, 0]));
const groups = Object.fromEntries(GROUPS.map((id) => [id, 0]));
const sourceKinds = { official: 0, reference: 0, map: 0 };
const countries = new Set();
const slugs = new Set();
const names = new Set();

function flag(slug, field, message) {
  issues.push({ slug: slug || "(unknown)", field, message });
}

const files = FILES.map((file) => ({ file, data: JSON.parse(readFileSync(file, "utf8")) }));
const curatedPlaces = files[0].data.places ?? [];
const curatedSlugs = new Set(curatedPlaces.map((place) => place.slug));
const curatedUrls = new Set(
  curatedPlaces.flatMap((place) => (place.sources ?? []).map((source) => source.url)),
);
const curatedNames = new Set(
  curatedPlaces.flatMap((place) =>
    [...nameVariants(place.name)].map(
      (name) => `${name}|${normalizedName(place.country)}`,
    ),
  ),
);
for (const { file, data } of files) {
  if (data.version !== 1) flag("", "version", `${file} version must be 1.`);
  if (!Array.isArray(data.places) || data.places.length === 0) {
    flag("", "places", `${file} has no places.`);
  }
}
const raw = { places: files.flatMap(({ data }) => data.places ?? []) };

for (const place of raw.places) {
  const slug = typeof place.slug === "string" ? place.slug : "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    flag(slug, "slug", "Slug must be lower-case words separated by hyphens.");
  } else if (slugs.has(slug)) {
    flag(slug, "slug", "Duplicate slug.");
  } else {
    slugs.add(slug);
  }

  const name = typeof place.name === "string" ? place.name.trim() : "";
  /* Distinct runs and trails can share a name in one country ("Blue Run",
     "Riverside Trail"); a duplicate identity must also be at the same place.
     Two decimal places is roughly a 1 km cell. */
  const pointKey = `${Math.round(Number(place.lat) * 100)}|${Math.round(Number(place.lon) * 100)}`;
  const nameKey = `${normalizedName(name)}|${normalizedName(place.country)}|${pointKey}`;
  if (!name) flag(slug, "name", "A published place needs a name.");
  else if (names.has(nameKey)) flag(slug, "name", "Duplicate name at the same location.");
  else names.add(nameKey);
  const facilityReason = facilityNameReason(name);
  /* The bundle builder quarantines a facility name before publication. The
     source audit should not fail on a record that is already excluded from
     every public payload; that would block the manual refresh forever. */
  const facilityIsQuarantined =
    facilityReason && activityVerdict(place).reason === "facility_name";
  if (facilityReason && !facilityIsQuarantined) {
    flag(slug, "name", `Facility/business name (${facilityReason}).`);
  }
  if (CLOSURE_WORDS.test(name)) {
    flag(slug, "name", "Closure/private name in a published activity place.");
  }
  if (NUMERIC_NAME.test(name) || !/\p{L}/u.test(name)) {
    flag(slug, "name", "A numeric-only name is not a discoverable place.");
  }
  if (!curatedSlugs.has(slug)) {
    const sourceUrls = (place.sources ?? []).map((source) => source.url);
    if (sourceUrls.some((url) => curatedUrls.has(url))) {
      flag(slug, "sources", "Generated record reuses a curated source URL.");
    }
    if (
      [...nameVariants(name)].some((variant) =>
        curatedNames.has(`${variant}|${normalizedName(place.country)}`),
      )
    ) {
      flag(slug, "name", "Generated record duplicates a curated name and country.");
    }
  }

  if (typeof place.country !== "string" || !place.country.trim()) {
    flag(slug, "country", "A country is required.");
  } else {
    for (const name of place.country.split(/\s*\/\s*/)) {
      if (name.trim()) countries.add(name.trim());
    }
  }
  if (typeof place.region !== "string" || !place.region.trim()) {
    flag(slug, "region", "A source region is required.");
  }
  if (typeof place.summary !== "string" || !place.summary.trim()) {
    flag(slug, "summary", "A short summary is required.");
  }
  if (typeof place.access !== "string" || !place.access.trim()) {
    flag(slug, "access", "An access/condition caveat is required.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(place.checkedAt ?? "")) {
    flag(slug, "checkedAt", "A checked date is required.");
  }
  if (
    !Number.isFinite(place.lat) ||
    place.lat < -90 ||
    place.lat > 90 ||
    !Number.isFinite(place.lon) ||
    place.lon < -180 ||
    place.lon > 180 ||
    (place.lat === 0 && place.lon === 0)
  ) {
    flag(slug, "coordinates", "A non-zero, in-range point is required.");
  }

  if (!Array.isArray(place.activities) || place.activities.length === 0) {
    flag(slug, "activities", "At least one activity is required.");
  } else {
    if (new Set(place.activities).size !== place.activities.length) {
      flag(slug, "activities", "Activities cannot repeat.");
    }
    for (const activity of place.activities) {
      if (!ACTIVITIES.includes(activity)) {
        flag(slug, "activities", `Unknown activity “${activity}”.`);
      } else {
        counts[activity] += 1;
      }
    }
    const primary = place.activities[0];
    if (ACTIVITY_GROUPS[primary]) groups[ACTIVITY_GROUPS[primary]] += 1;
    if (primaryCounts[primary] !== undefined) primaryCounts[primary] += 1;
  }

  if (!Array.isArray(place.sources) || place.sources.length === 0) {
    flag(slug, "sources", "At least one named source is required.");
  } else {
    for (const source of place.sources) {
      if (!source.label?.trim()) flag(slug, "sources.label", "Source label is empty.");
      if (!/^https:\/\//.test(source.url ?? "")) {
        flag(slug, "sources.url", "Source URL must be https.");
      }
      if (!source.license?.trim()) flag(slug, "sources.license", "Source licence is empty.");
      if (!["official", "reference", "map"].includes(source.kind)) {
        flag(slug, "sources.kind", "Source kind must be official, reference or map.");
      } else {
        sourceKinds[source.kind] += 1;
      }
    }
  }
}

for (const activity of ACTIVITIES) {
  if (counts[activity] === 0) continue;
  if (ESTABLISHED_ACTIVITIES.has(activity) && counts[activity] < 4) {
    flag("", "activities", `${activity} has only ${counts[activity]} places.`);
  }
  if (primaryCounts[activity] < 1) {
    flag("", "activities", `${activity} has no primary record.`);
  }
}

if (issues.length) {
  console.error(`Activity audit flagged ${issues.length} issue(s):`);
  for (const issue of issues) {
    console.error(`- ${issue.slug} [${issue.field}] ${issue.message}`);
  }
  process.exitCode = 1;
} else {
  if (process.env.SKIP_SOURCE_CHECK === "1") {
    console.log(
      `Structure-only pass: ${raw.places.length} activity places, ${countries.size} countries, 0 flagged. Source checks skipped.`,
    );
  } else {
    const { issues: sourceIssues, stats } = await checkActivitySources(raw.places);
    if (sourceIssues.length) {
      console.error(`Activity source audit flagged ${sourceIssues.length} issue(s):`);
      for (const issue of sourceIssues) {
        console.error(`- ${issue.slug} [${issue.field}] ${issue.message}`);
      }
      process.exitCode = 1;
    } else {
      const activityList = ACTIVITIES.map(
        (id) => `${id} ${counts[id]}`,
      ).join(", ");
      console.log(
        `Audited ${raw.places.length} activity places in ${countries.size} countries: ${raw.places.length} valid, 0 flagged.`,
      );
      console.log(`Activities: ${activityList}.`);
      console.log(
        `Primary: ${ACTIVITIES.map((id) => `${id} ${primaryCounts[id]}`).join(", ")}.`,
      );
      console.log(
        `Groups: ${GROUPS.map((id) => `${id} ${groups[id]}`).join(", ")}. Sources: ${sourceKinds.official} official, ${sourceKinds.reference} reference, ${sourceKinds.map} map.`,
      );
      console.log(
        `Source check: ${stats.wikiTitles} Wikipedia pages, ${stats.osmElements} OpenStreetMap elements and ${stats.officialPages} official pages resolved; every primary source mentions its primary activity and every OSM element carries all of its listed activity tags.`,
      );
      console.log(
        "No facility/tour names, closure names, duplicate identities, missing sources or 0,0 points were found.",
      );
      console.log(
        "This audit checks curation and identity fields, not legal access, route conditions or current closures.",
      );
    }
  }
}
