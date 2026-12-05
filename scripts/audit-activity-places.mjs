#!/usr/bin/env node
/**
 * Audit the curated activity layer.
 *
 * This is deliberately not a bulk importer. It checks that every published
 * activity record has an identity, a coordinate, an activity, a public source,
 * a checked date and an access caveat, and that no facility/tour-product name
 * slipped into the layer. It is safe to run after a curation change.
 */
import { readFileSync } from "node:fs";
import process from "node:process";
import { checkActivitySources } from "./lib/activity-source-check.mjs";

const FILE = "data/activity-places.json";
const ACTIVITIES = [
  "kayaking",
  "whitewater",
  "tubing",
  "surfing",
  "hiking",
  "backpacking",
  "snowshoeing",
  "mountain-biking",
  "cycling",
  "via-ferrata",
];
const GROUPS = ["water", "trail", "wheels", "vertical"];
const ACTIVITY_GROUPS = {
  kayaking: "water",
  whitewater: "water",
  tubing: "water",
  surfing: "water",
  hiking: "trail",
  backpacking: "trail",
  snowshoeing: "trail",
  "mountain-biking": "wheels",
  cycling: "wheels",
  "via-ferrata": "vertical",
};
const FACILITY_WORDS =
  /\b(lodge|hotel|motel|hostel|restaurant|cafe|café|parking|rental|resort|campground|visitor centre|water ?park|theme park|amusement|bikepark|bike park|hut|haus|inn)\b/i;
const CLOSURE_WORDS = /\b(closed|closure|private|no access|no climbing)\b/i;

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

const raw = JSON.parse(readFileSync(FILE, "utf8"));
if (raw.version !== 1) flag("", "version", "The activity file version must be 1.");
if (!Array.isArray(raw.places) || raw.places.length === 0) {
  flag("", "places", "The activity file has no places.");
}

for (const place of raw.places ?? []) {
  const slug = typeof place.slug === "string" ? place.slug : "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    flag(slug, "slug", "Slug must be lower-case words separated by hyphens.");
  } else if (slugs.has(slug)) {
    flag(slug, "slug", "Duplicate slug.");
  } else {
    slugs.add(slug);
  }

  const name = typeof place.name === "string" ? place.name.trim() : "";
  const nameKey = `${name.toLowerCase()}|${place.country ?? ""}`;
  if (!name) flag(slug, "name", "A published place needs a name.");
  else if (names.has(nameKey)) flag(slug, "name", "Duplicate name in the same country.");
  else names.add(nameKey);
  if (FACILITY_WORDS.test(name)) {
    flag(slug, "name", "Facility word in an activity place name.");
  }
  if (CLOSURE_WORDS.test(name)) {
    flag(slug, "name", "Closure/private name in a published activity place.");
  }

  if (typeof place.country !== "string" || !place.country.trim()) {
    flag(slug, "country", "A country is required.");
  } else {
    countries.add(place.country.trim());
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
  if (counts[activity] < 4) {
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
      `Audited ${raw.places.length} curated activity places in ${countries.size} countries: ${raw.places.length} valid, 0 flagged.`,
    );
    console.log(`Activities: ${activityList}.`);
    console.log(
      `Primary: ${ACTIVITIES.map((id) => `${id} ${primaryCounts[id]}`).join(", ")}.`,
    );
    console.log(
      `Groups: ${GROUPS.map((id) => `${id} ${groups[id]}`).join(", ")}. Sources: ${sourceKinds.official} official, ${sourceKinds.reference} reference, ${sourceKinds.map} map.`,
    );
    console.log(
      `Source check: ${stats.wikiTitles} Wikipedia pages, ${stats.osmElements} OpenStreetMap elements and ${stats.officialPages} official pages resolved; every primary source mentions its primary activity.`,
    );
    console.log(
      "No facility/tour names, closure names, duplicate identities, missing sources or 0,0 points were found.",
    );
    console.log(
      "This audit checks curation and identity fields, not legal access, route conditions or current closures.",
    );
  }
}
