#!/usr/bin/env node
/**
 * Sceptical spot-check for the generated activity catalogue.
 *
 * The full audit checks every source. This sampler is the second pair of eyes:
 * it picks records from every activity and several countries, follows the
 * stored OSM element link, fetches the element's current tags from the OSM API,
 * and proves that the tags are the activity the record claims — not a facility,
 * a proposed/construction placeholder, a numeric name or a curated duplicate.
 *
 * Usage:
 *   node scripts/verify-activity-sample.mjs
 *   node scripts/verify-activity-sample.mjs --per-activity 5 --verbose
 */
import { readFileSync } from "node:fs";

const GROUPS = ["water", "trail", "wheels", "vertical"];
const ACTIVITIES = [
  "whitewater",
  "kayaking",
  "tubing",
  "surfing",
  "scuba-diving",
  "hiking",
  "backpacking",
  "snowshoeing",
  "horse-riding",
  "mountain-biking",
  "cycling",
  "via-ferrata",
];
const ACTIVITY_GROUPS = {
  kayaking: "water",
  whitewater: "water",
  tubing: "water",
  surfing: "water",
  "scuba-diving": "water",
  hiking: "trail",
  backpacking: "trail",
  snowshoeing: "trail",
  "horse-riding": "trail",
  "mountain-biking": "wheels",
  cycling: "wheels",
  "via-ferrata": "vertical",
};
const OSM_TAG = {
  "via-ferrata": (tags) => tags.highway === "via_ferrata",
  whitewater: (tags) =>
    tags.waterway === "rapids" ||
    /^(?:[1-6](?:[+-])?|~|x|yes|true|rapids?|whitewater)$/i.test(
      String(tags.whitewater ?? "").trim(),
    ),
  kayaking: (tags) => tags.route === "canoe",
  surfing: (tags) => tags.sport === "surfing",
  "scuba-diving": (tags) => tags.sport === "scuba_diving",
  hiking: (tags) => tags.route === "foot" || tags.route === "hiking",
  backpacking: (tags) => tags.route === "foot" || tags.route === "hiking",
  snowshoeing: (tags) => tags.route === "snowshoe",
  "horse-riding": (tags) => tags.route === "horse",
  "mountain-biking": (tags) => tags.route === "mtb",
  cycling: (tags) => tags.route === "bicycle",
  tubing: (tags) => tags.sport === "tubing",
};
const FACILITY_NAME =
  /\b(lodge|hotel|motel|hostel|restaurant|cafe|café|parking|rental|resort|campground|visitor cent(?:er|re)|water ?park|theme park|amusement|bikepark|bike park|surf\s*(?:club|school|shop|camp|hub)|dive\s*(?:centre|center|school|shop|club|resort)|tauchschule|tauchsport|tauchclub|duikclub|plongée|plongee|escafandrisme|escafandrismo|riding\s*(?:school|centre|center|stable|club)|equestrian\s*cent(?:er|re)|reitschule|reitstall|pferdehof|reitverein|pferdeverein|kletterwald|hochseilgarten|seilpark|adventure park|hut|haus|inn|marina|slipway|boatyard)\b/i;
const PLACEHOLDER_NAME =
  /\b(proposed|project|planned|planning|construction|under construction|temporary|closed|detour|deviation|alternate route|revisar|todo)\b/i;
const NON_OPERATIONAL = [
  "proposed",
  "construction",
  "abandoned",
  "disused",
  "razed",
  "demolished",
  "removed",
];

const args = process.argv.slice(2);
const perActivity = Math.max(
  1,
  Number(args[args.indexOf("--per-activity") + 1]) || 3,
);
const verbose = args.includes("--verbose");
const UA = "TerraneCuration/1.0 (activity sample; contact: local)";

function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function decodeXml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function tagsForElement(xml, type, id) {
  const match = new RegExp(
    `<${type} id="${id}"[^>]*>([\\s\\S]*?)<\\/${type}>`,
  ).exec(xml);
  if (!match) return null;
  const tags = {};
  for (const tag of match[1].matchAll(/<tag k="([^"]+)" v="([^"]*)"\/>/g)) {
    tags[decodeXml(tag[1])] = decodeXml(tag[2]);
  }
  return tags;
}

function osmApiUrl(url) {
  const match =
    /^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/(\d+)$/.exec(
      url,
    );
  if (!match) return null;
  return {
    type: match[1],
    id: match[2],
    api: `https://api.openstreetmap.org/api/0.6/${match[1]}/${match[2]}`,
  };
}

function sampleFor(activity, places) {
  const candidates = places
    .filter(
      (place) =>
        place.activities?.includes(activity) &&
        place.sources?.[0]?.kind === "map" &&
        osmApiUrl(place.sources[0].url ?? ""),
    )
    .sort((left, right) => left.slug.localeCompare(right.slug));
  const chosen = [];
  const countries = new Set();
  for (const place of candidates) {
    if (countries.has(place.country)) continue;
    chosen.push(place);
    countries.add(place.country);
    if (chosen.length >= perActivity) break;
  }
  for (const place of candidates) {
    if (chosen.includes(place)) continue;
    chosen.push(place);
    if (chosen.length >= perActivity) break;
  }
  return chosen;
}

function validateTags(place, tags, activity) {
  const issues = [];
  if (!OSM_TAG[activity]?.(tags)) {
    issues.push(
      `element does not carry ${activity} tags (${JSON.stringify(tags)})`,
    );
  }
  if (normalize(tags.name) !== normalize(place.name)) {
    issues.push(`name mismatch (record “${place.name}”, OSM “${tags.name ?? "none"}”)`);
  }
  if (!tags.name || !/\p{L}{2}/u.test(tags.name)) {
    issues.push("OSM feature has no real name");
  }
  if (
    FACILITY_NAME.test(place.name) ||
    FACILITY_NAME.test(tags.name ?? "") ||
    /(?:tauchsport|tauchclub|tauchschule|duikclub|plong[eé]e|escafandrisme|escafandrismo|reitverein|pferdeverein)/i.test(
      place.name,
    )
  ) {
    issues.push("facility word in name");
  }
  if (PLACEHOLDER_NAME.test(place.name) || PLACEHOLDER_NAME.test(tags.name ?? "")) {
    issues.push("proposed/construction/closure word in name");
  }
  if (/^\d+$/.test(place.name.trim())) {
    issues.push("numeric-only name");
  }
  for (const key of NON_OPERATIONAL) {
    if (tags[key] && !/^(no|false)$/i.test(tags[key])) {
      issues.push(`non-operational tag ${key}=${tags[key]}`);
    }
  }
  if (tags.highway === "construction" || tags.route === "construction") {
    issues.push("construction route");
  }
  if (tags.building || tags.shop || tags.amenity || tags.tourism || tags.office) {
    issues.push("facility/indoor element");
  }
  if (/^(marina|slipway|water_park|sports_centre)$/.test(tags.leisure ?? "")) {
    issues.push(`facility leisure=${tags.leisure}`);
  }
  if (tags.man_made === "water_tower" || tags.waterway === "slipway") {
    issues.push(`facility ${tags.man_made ?? tags.waterway}`);
  }
  return issues;
}

async function fetchText(url, options = {}) {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": UA, Accept: options.accept ?? "*/*" },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

const curated = JSON.parse(readFileSync("data/activity-places.json", "utf8"));
const curatedSlugs = new Set((curated.places ?? []).map((place) => place.slug));
const curatedUrls = new Set(
  (curated.places ?? []).flatMap((place) =>
    (place.sources ?? []).map((source) => source.url),
  ),
);
const curatedNames = new Set(
  (curated.places ?? []).flatMap((place) => [
    `${normalize(place.name)}|${normalize(place.country)}`,
    `${normalize(place.name.replace(/\s*\([^)]*\)\s*$/, ""))}|${normalize(place.country)}`,
  ]),
);
const places = GROUPS.flatMap(
  (group) =>
    JSON.parse(readFileSync(`public/data/activity/${group}.json`, "utf8"))
      .places ?? [],
);

const samples = ACTIVITIES.flatMap((activity) =>
  sampleFor(activity, places).map((place) => ({ activity, place })),
);
const issues = [];
const verified = [];
for (const { activity, place } of samples) {
  const source = place.sources[0];
  const parsed = osmApiUrl(source.url);
  const urlKey = `${normalize(place.name)}|${normalize(place.country)}`;
  if (
    !curatedSlugs.has(place.slug) &&
    (curatedUrls.has(source.url) ||
      curatedNames.has(urlKey) ||
      curatedNames.has(
        `${normalize(place.name.replace(/\b(?:beach|trail|route|river|falls|park)$/i, ""))}|${normalize(place.country)}`,
      ))
  ) {
    issues.push(`${place.slug}: duplicate of a curated place`);
  }
  if (!parsed) {
    issues.push(`${place.slug}: not an OSM element URL (${source.url})`);
    continue;
  }
  let tags;
  try {
    // Follow the stored public element link as well as the API record.
    await fetchText(source.url, { accept: "text/html" });
    tags = tagsForElement(
      await fetchText(parsed.api, { accept: "application/xml" }),
      parsed.type,
      parsed.id,
    );
  } catch (error) {
    issues.push(`${place.slug}: OSM source failed (${error.message})`);
    continue;
  }
  if (!tags) {
    issues.push(`${place.slug}: OSM element not found (${parsed.type}/${parsed.id})`);
    continue;
  }
      const tagIssues = validateTags(place, tags, activity);
  if (tagIssues.length) {
    for (const issue of tagIssues) issues.push(`${place.slug}: ${issue}`);
  } else {
    verified.push({ activity, place, tags, api: parsed.api });
    console.log(
      `PASS ${activity.padEnd(16)} ${place.name} (${place.country}) ${parsed.type}/${parsed.id} ${JSON.stringify(
        Object.fromEntries(
          Object.entries(tags).filter(([key]) =>
            [
              "highway",
              "route",
              "sport",
              "whitewater",
              "waterway",
              "name",
              "network",
            ].includes(key),
          ),
        ),
      )}`,
    );
  }
  if (verbose) console.log(`  ${source.url}`);
  await new Promise((resolve) => setTimeout(resolve, 250));
}

console.log(
  `\nSampled ${samples.length} records across ${new Set(samples.map((entry) => entry.activity)).size} activities and ${new Set(samples.map((entry) => entry.place.country)).size} countries; ${verified.length} passed and ${issues.length} issue(s) found.`,
);
if (issues.length) {
  for (const issue of issues) console.error(`FAIL ${issue}`);
  process.exitCode = 1;
}
