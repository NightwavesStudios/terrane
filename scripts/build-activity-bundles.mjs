#!/usr/bin/env node
/**
 * Build the client-facing activity bundles.
 *
 * The canonical data stays in data/activity-places.json and
 * data/activity-osm-places.json for curation and the source audit. The client
 * must not import either 13 MB file: it gets one combined bundle per category
 * under public/data/activity, plus a small metadata file and a slug index.
 *
 * Run after changing either canonical file, or automatically at the end of
 * `npm run sync:activity-pois`.
 */
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildActivityLinks } from "./lib/activity-links.mjs";
import {
  activityVerdict,
  cleanActivityName,
} from "./lib/poi-evidence.mjs";

const CURATED_FILE = "data/activity-places.json";
const GENERATED_FILE = "data/activity-osm-places.json";
const OUTPUT_DIR = path.join("public", "data", "activity");
const META_FILE = path.join("data", "activity-meta.json");
const GROUP_IDS = ["water", "trail", "snow", "wheels", "vertical"];
const GROUP_OF = {
  kayaking: "water",
  whitewater: "water",
  tubing: "water",
  surfing: "water",
  "scuba-diving": "water",
  hiking: "trail",
  backpacking: "trail",
  "alpine-skiing": "snow",
  snowboarding: "snow",
  "ski-touring": "snow",
  "cross-country-skiing": "snow",
  snowshoeing: "snow",
  sledding: "snow",
  "horse-riding": "trail",
  "mountain-biking": "wheels",
  cycling: "wheels",
  "via-ferrata": "vertical",
};

export function buildActivityBundles() {
  const curated = JSON.parse(readFileSync(CURATED_FILE, "utf8"));
  const generated = JSON.parse(readFileSync(GENERATED_FILE, "utf8"));
  const curatedPlaces = Array.isArray(curated.places) ? curated.places : [];
  const generatedPlaces = Array.isArray(generated.places) ? generated.places : [];
  const sourcePlaces = [...curatedPlaces, ...generatedPlaces];

  function groupFor(place) {
    const primary = place.activities?.[0];
    return GROUP_OF[primary] ?? "trail";
  }

  /* The published set is regenerated from evidence, never hand-edited. A
     quarantined record is dropped before it can reach a bundle, index or
     search payload; its verdict stays in the catalogue report. */
  const evaluated = sourcePlaces.map((place) => {
    place.name = cleanActivityName(place.name);
    return { place, verdict: activityVerdict(place) };
  });
  const published = evaluated.filter(
    (entry) => entry.verdict.status === "published",
  );
  const quarantined = evaluated.filter(
    (entry) => entry.verdict.status === "quarantined",
  );
  const allPlaces = published.map((entry) => entry.place);
  const curatedSlugs = new Set(curatedPlaces.map((place) => place.slug));
  const checkedAt =
    generated.checkedAt && generated.checkedAt > curated.checkedAt
      ? generated.checkedAt
      : curated.checkedAt;

  for (const { place, verdict } of published) {
    place.verification = {
      status: "verified",
      method: verdict.evidence.method,
      reason: verdict.reason,
      source: verdict.evidence.sourceLabel,
      sourceUrl: verdict.evidence.sourceUrl,
      checkedAt,
    };
    place.links = buildActivityLinks(place);
  }

  const groups = Object.fromEntries(GROUP_IDS.map((id) => [id, []]));
  const index = {};
  for (const place of allPlaces) {
    const group = groupFor(place);
    groups[group].push(place);
    index[place.slug] = group;
  }

  mkdirSync(OUTPUT_DIR, { recursive: true });

  for (const [group, places] of Object.entries(groups)) {
  // Curated first, then name: the category page uses the same order, and the
  // payload stays deterministic between syncs.
  places.sort((left, right) => {
    const curatedOrder =
      Number(curatedSlugs.has(right.slug)) - Number(curatedSlugs.has(left.slug));
    return curatedOrder || left.name.localeCompare(right.name);
  });
  const output = {
    version: 1,
    checkedAt,
    places,
  };
  const target = path.join(OUTPUT_DIR, `${group}.json`);
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, JSON.stringify(output));
  renameSync(tmp, target);
}

const indexTarget = path.join(OUTPUT_DIR, "index.json");
const indexTmp = `${indexTarget}.tmp`;
writeFileSync(indexTmp, JSON.stringify({ version: 1, groups: index }));
renameSync(indexTmp, indexTarget);

/* A compact cross-category index powers Discover. One record is a few dozen
   bytes; the detail bundles stay the authority and are still loaded lazily. */
  const search = allPlaces
    .map((place) => ({
      s: place.slug,
      n: place.name,
      c: place.country,
      r: place.region,
      g: groupFor(place),
      a: place.activities ?? [],
      lat: place.lat,
      lon: place.lon,
      k: curatedSlugs.has(place.slug) ? 1 : 0,
    }))
    .sort((left, right) => right.k - left.k || left.n.localeCompare(right.n));
  const searchTarget = path.join(OUTPUT_DIR, "search.json");
  const searchTmp = `${searchTarget}.tmp`;
  writeFileSync(searchTmp, JSON.stringify({ version: 1, places: search }));
  renameSync(searchTmp, searchTarget);

  const activities = Object.fromEntries(
    Object.keys(GROUP_OF).map((activity) => [activity, 0]),
  );
  const primaryActivities = Object.fromEntries(
    Object.keys(GROUP_OF).map((activity) => [activity, 0]),
  );
  const groupCounts = Object.fromEntries(
    GROUP_IDS.map((id) => [id, groups[id].length]),
  );
  const groupActivityCounts = Object.fromEntries(
    GROUP_IDS.map((id) => [
      id,
      Object.fromEntries(Object.keys(GROUP_OF).map((activity) => [activity, 0])),
    ]),
  );
  const curatedSlugsByGroup = Object.fromEntries(
    GROUP_IDS.map((id) => [id, []]),
  );
  for (const place of curatedPlaces) {
    if (index[place.slug]) {
      curatedSlugsByGroup[groupFor(place)].push(place.slug);
    }
  }
  for (const place of allPlaces) {
    const group = groupFor(place);
    for (const activity of place.activities ?? []) {
      if (activity in activities) activities[activity] += 1;
      if (activity in groupActivityCounts[group]) {
        groupActivityCounts[group][activity] += 1;
      }
    }
    if (place.activities?.[0] in primaryActivities) {
      primaryActivities[place.activities[0]] += 1;
    }
  }

  const meta = {
    version: 1,
    checkedAt,
    count: allPlaces.length,
    curatedCount: allPlaces.filter((place) => curatedSlugs.has(place.slug)).length,
    generatedCount: allPlaces.filter((place) => !curatedSlugs.has(place.slug))
      .length,
    quarantinedCount: quarantined.length,
    countries: new Set(
      allPlaces.flatMap((place) =>
        String(place.country)
          .split(/\s*\/\s*/)
          .map((name) => name.trim())
          .filter(Boolean),
      ),
    ).size,
    activityCount: Object.keys(activities).length,
    groupCounts,
    groupActivityCounts,
    activityCounts: activities,
    primaryActivityCounts: primaryActivities,
    curatedSlugsByGroup,
  };
  const metaTmp = `${META_FILE}.tmp`;
  writeFileSync(metaTmp, `${JSON.stringify(meta, null, 2)}\n`);
  renameSync(metaTmp, META_FILE);

  console.log(
    `Wrote ${GROUP_IDS.length} activity bundles (${allPlaces.length} places) to ${OUTPUT_DIR}.`,
  );
  for (const id of GROUP_IDS) {
    console.log(`  ${id}: ${groupCounts[id].toLocaleString("en-US")}`);
  }
  if (quarantined.length) {
    console.log(
      `  Quarantined ${quarantined.length.toLocaleString("en-US")} activity record(s):`,
    );
    for (const { place, verdict } of quarantined) {
      console.log(`    ${place.slug}: ${verdict.reason}`);
    }
  }

  return {
    allPlaces,
    curatedPlaces,
    generatedPlaces,
    published,
    quarantined,
    meta,
    checkedAt,
  };
}

const isMain =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) buildActivityBundles();
