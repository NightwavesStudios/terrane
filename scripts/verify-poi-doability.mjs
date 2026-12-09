#!/usr/bin/env node
/**
 * Verify doability across the whole catalogue and write the manifest the UI
 * uses to gate records.
 *
 * Command:
 *   npm run verify:doability
 *
 * What it does:
 *   1. Evaluates every activity place, climbing record, cave system and summit.
 *   2. Builds exact source candidates from the source registry.
 *   3. Checks accepted URLs live, with a shared rate limit and a persisted URL
 *      cache. A cached check within --max-age-days is reused, not refetched.
 *   4. Writes a per-record verdict, a JSON/Markdown operator report and the
 *      compact public manifest consumed by the client.
 *
 * It never reads an Adventure Projects page body. Mountain Project links are
 * checked with HEAD only; no route or area data is stored.
 *
 * Usage:
 *   node scripts/verify-poi-doability.mjs
 *   node scripts/verify-poi-doability.mjs --max-age-days=7
 *   node scripts/verify-poi-doability.mjs --force
 *   node scripts/verify-poi-doability.mjs --offline
 *   node scripts/verify-poi-doability.mjs --max-urls=25
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { buildActivityBundles } from "./build-activity-bundles.mjs";
import {
  DOABILITY_DEFINITION,
  DOABILITY_REGISTRY_VERSION,
  SOURCE_CLASS_LABELS,
  SOURCE_REGISTRY,
  classifyDoabilitySource,
} from "./lib/doability-registry.mjs";
import {
  checkUrls,
  fetchPageTitles,
  fetchWikipediaExternalLinks,
  fetchWikidataOfficialSites,
  readCache,
  writeCache,
} from "./lib/doability-fetch.mjs";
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
const SUMMIT_FILE = path.join(ROOT, "data", "world-summits.json");
const VERDICTS_FILE = path.join(ROOT, "data", "poi-doability-verdicts.json");
const EVIDENCE_FILE = path.join(ROOT, "data", "poi-doability-evidence.json");
const PRUNE_FILE = path.join(ROOT, "data", "poi-doability-prune-report.json");
const REPORT_JSON = path.join(ROOT, "data", "poi-doability-report.json");
const REPORT_MD = path.join(ROOT, "data", "poi-doability-report.md");
const MANIFEST_FILE = path.join(ROOT, "public", "data", "verification.json");
const PUBLIC_REPORT = path.join(ROOT, "public", "data", "poi-doability-report.md");
const RUN_FILE = path.join(ROOT, "artifacts", "doability-run.json");
const TODAY = new Date().toISOString().slice(0, 10);

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const valueOf = (name, fallback) => {
  const prefix = `--${name}=`;
  const found = args.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};
const OFFLINE = hasFlag("--offline");
const FORCE = hasFlag("--force");
const MAX_AGE_DAYS = Number(valueOf("max-age-days", "7"));
const MAX_URLS = Number(valueOf("max-urls", "0"));
/* Recorded-climb areas are real destinations, not every individual boulder
 * problem. A candidate needs at least five recorded climbs across all styles;
 * smaller records stay in the source catalogue and are reported as below the
 * expansion threshold rather than being silently treated as unverifiable. */
const MIN_RECORDED_CLIMBS = 5;
const ONLY = new Set(
  valueOf("only", "activity,climbing,cave,peak")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
);

const ACTIVITY_GROUPS = [
  "climbing",
  "mountains-trails",
  "caving",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
];
const GROUP_OF = {
  kayaking: "water",
  canoeing: "water",
  whitewater: "water",
  rafting: "water",
  "stand-up-paddleboarding": "water",
  tubing: "water",
  surfing: "water",
  "scuba-diving": "water",
  canyoning: "water",
  freediving: "water",
  snorkeling: "water",
  "open-water-swimming": "water",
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
  "mountain-biking": "cycling-riding",
  bikepacking: "cycling-riding",
  cycling: "cycling-riding",
  "road-cycling": "cycling-riding",
  "gravel-cycling": "cycling-riding",
  "via-ferrata": "climbing",
  paragliding: "air",
  "hang-gliding": "air",
};
const DISCIPLINE_ALIASES = {
  whitewater: "kayaking",
  "alpine-skiing": "skiing",
  "horse-riding": "horseback-riding",
  cycling: "cycling-routes",
};
const CLIMBING_STYLE_DISCIPLINE = {
  trad: "trad-climbing",
  sport: "sport-climbing",
  bouldering: "bouldering",
  multipitch: "multi-pitch-climbing",
  ice: "ice-climbing",
  mixed: "mixed-climbing",
  alpine: "alpine-climbing",
  aid: "trad-climbing",
  tr: "sport-climbing",
  snow: "alpine-climbing",
  deepwatersolo: "bouldering",
};

function reasonCounts(records) {
  const counts = {};
  for (const record of records) {
    if (record.verified) continue;
    const key = record.reason ?? "unknown";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).sort((left, right) => right[1] - left[1]),
  );
}

function disciplineForActivity(activity) {
  return DISCIPLINE_ALIASES[activity] ?? activity;
}

function climbingDiscipline(row) {
  const top = (row[9] ?? [])
    .filter(([code, count]) => Number(count) > 0 && CLIMBING_STYLE_DISCIPLINE[code])
    .sort((left, right) => Number(right[1]) - Number(left[1]))[0];
  return top ? CLIMBING_STYLE_DISCIPLINE[top[0]] : "climbing";
}

function candidate(url, kind, label, group) {
  if (!url) return null;
  return { url, kind, label: label ?? kind, group };
}

function classifyCandidates(candidates) {
  const classified = [];
  const accepted = [];
  for (const entry of candidates.filter(Boolean)) {
    const result = classifyDoabilitySource(entry.url, {
      kind: entry.kind,
      label: entry.label,
      group: entry.group,
    });
    const record = { ...entry, ...result };
    classified.push(record);
    if (result.accepted) accepted.push(record);
  }
  return { classified, accepted };
}

function failureReason(classified, results, offline = false) {
  if (offline) return "not_checked_offline";
  const outcomes = classified
    .map((entry) => results.get(entry.url)?.outcome)
    .filter(Boolean);
  if (outcomes.includes("blocked")) return "source_blocked";
  if (outcomes.includes("dead")) return "source_dead";
  if (outcomes.includes("server_error")) return "source_server_error";
  if (outcomes.includes("failed")) return "source_unreachable";
  if (outcomes.includes("ok")) return "source_ok_but_not_selected";
  if (classified.some((entry) => entry.reason === "search_url")) {
    return "search_only_source";
  }
  if (classified.some((entry) => entry.class === "identity")) {
    return "identity_only_source";
  }
  if (classified.some((entry) => entry.class === "social_or_aggregator")) {
    return "social_or_aggregator_source";
  }
  if (classified.length) return "no_accepted_doability_source";
  return "no_doability_source";
}

function verdictFor(record, classified, accepted, results, peakIdentity = new Map()) {
  const liveAccepted = accepted
    .map((entry) => ({ entry, result: results.get(entry.url) }))
    .filter(({ result }) => result?.outcome === "ok");
  const eligibleAccepted = liveAccepted.filter(
    ({ entry }) => record.kind !== "peak" || isPeakSourcePage(entry),
  );
  const successful = eligibleAccepted.find(
    ({ entry }) =>
      record.kind !== "peak" ||
      peakIdentity.get(`${record.key}\u0000${entry.url}`)?.match === true,
  );
  if (successful) {
    return {
      verified: true,
      reason: successful.entry.reason,
      sourceUrl: successful.entry.url,
      sourceClass: successful.entry.class,
      sourceLabel: successful.entry.label,
      checkedAt: successful.result.checkedAt,
    };
  }
  if (record.excludedReason) {
    return {
      verified: false,
      reason: record.excludedReason,
      sourceUrl: null,
      sourceClass: null,
      sourceLabel: null,
      checkedAt: new Date().toISOString(),
    };
  }
  let reason = failureReason(classified, results, OFFLINE);
  if (record.kind === "peak" && !accepted.length && record.externalLinkCount === 0) {
    // A peak with no discovered external page and no official P856 is not
    // "identity only" in the useful sense; it simply has no candidate source.
    reason = "no_doability_source";
  }
  if (record.kind === "peak" && liveAccepted.length && !successful) {
    reason = eligibleAccepted.length ? "source_name_mismatch" : "source_not_doability_page";
  }
  return {
    verified: false,
    reason,
    sourceUrl: accepted[0]?.url ?? classified[0]?.url ?? null,
    sourceClass: null,
    sourceLabel: null,
    checkedAt: new Date().toISOString(),
  };
}

async function loadPeakModule() {
  try {
    return await importBundledModule(
      ROOT,
      "doability-peaks",
      [
        'export { ALL_PEAKS } from "./src/data/catalogue.ts";',
        'export { ALL_PEAK_AREAS } from "./src/lib/peakAreas.ts";',
        "",
      ].join("\n"),
    );
  } catch (error) {
    // world-summits.json is enough for the verification run; the app's extra
    // curated summit objects are still covered by that generated index.
    console.warn(
      `Could not load app peaks; falling back to data/world-summits.json: ${
        error instanceof Error ? error.message : error
      }`,
    );
    return null;
  }
}

const GENERIC_SUMMIT_NAME_TOKENS = new Set([
  "the", "mount", "mt", "mountain", "mountains", "peak", "peaks", "summit", "summits",
  "pico", "pic", "monte", "mont", "cerro", "volcan", "volcano", "national", "monument",
  "park", "state", "forest", "wilderness", "area", "trail", "range", "massif", "group",
  "de", "del", "der", "die", "das", "la", "le", "les", "du", "el", "sierra", "north",
  "south", "east", "west", "hill", "point", "pointe", "knob", "butte", "dome", "ridge",
  "creek", "gulch", "spur", "head", "bench", "tor", "crag", "fell", "down",
]);

function normalizedWords(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&[a-z]+;/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** A page title/heading must name a distinctive part of this summit. */
const US_STATE_ABBREVIATIONS = {
  alabama: "al", alaska: "ak", arizona: "az", arkansas: "ar", california: "ca",
  colorado: "co", connecticut: "ct", delaware: "de", florida: "fl", georgia: "ga",
  hawaii: "hi", idaho: "id", illinois: "il", indiana: "in", iowa: "ia", kansas: "ks",
  kentucky: "ky", louisiana: "la", maine: "me", maryland: "md", massachusetts: "ma",
  michigan: "mi", minnesota: "mn", mississippi: "ms", missouri: "mo", montana: "mt",
  nebraska: "ne", nevada: "nv", "new hampshire": "nh", "new jersey": "nj",
  "new mexico": "nm", "new york": "ny", "north carolina": "nc", "north dakota": "nd",
  ohio: "oh", oklahoma: "ok", oregon: "or", pennsylvania: "pa", "rhode island": "ri",
  "south carolina": "sc", "south dakota": "sd", tennessee: "tn", texas: "tx", utah: "ut",
  vermont: "vt", virginia: "va", washington: "wa", "west virginia": "wv",
  wisconsin: "wi", wyoming: "wy", "district of columbia": "dc",
};

const PEAK_LAND_MANAGER_HOSTS = [
  /(^|\.)nps\.gov$/i,
  /(^|\.)fs\.usda\.gov$/i,
  /(^|\.)blm\.gov$/i,
  /(^|\.)recreation\.gov$/i,
  /(^|\.)fws\.gov$/i,
  /(^|\.)nifc\.gov$/i,
  /(^|\.)parks\.[a-z]{2}\.gov$/i,
  /(^|\.)dcnr\.pa\.gov$/i,
  /(^|\.)ncparks\.gov$/i,
  /(^|\.)fpr\.vermont\.gov$/i,
  /(^|\.)dlnr\.hawaii\.gov$/i,
  /(^|\.)phoenix\.gov$/i,
];

function isPeakSourcePage(entry) {
  if (!entry?.url) return false;
  let url;
  try {
    url = new URL(entry.url);
  } catch {
    return false;
  }
  if (entry.class === "specialist_exact") {
    return !/(?:^|\/)(?:trip-report|forum|articles?|user|images?|route|routes|beta)(?:\/|$)/i.test(url.pathname);
  }
  if (entry.class === "project_exact" || entry.class === "operator_exact") return true;
  if (entry.class !== "land_manager") return false;
  if (!PEAK_LAND_MANAGER_HOSTS.some((pattern) => pattern.test(url.hostname))) return false;
  return !/(?:^|\/)(?:news|story|learn|historyculture|history|media|publication|catalog|search|product|geolex|archaeology|datastore|reference|profile|report|research)(?:\/|$)/i.test(
    url.pathname,
  );
}

function pageTitleMatchesPeak(title, name, location = "") {
  const primary = String(title ?? "").split(" · ")[0].split(" : ")[0].trim();
  const titleWords = normalizedWords(primary);
  if (!titleWords.length) return false;
  const nameWords = normalizedWords(name);
  if (!nameWords.length) return false;

  // The page must name this exact peak, not just its parent range or massif.
  let phraseAt = -1;
  for (let index = 0; index <= titleWords.length - nameWords.length; index += 1) {
    if (nameWords.every((word, offset) => titleWords[index + offset] === word)) {
      phraseAt = index;
      break;
    }
  }
  if (phraseAt < 0) return false;

  // Parenthetical and state qualifiers are disambiguators. If the page names
  // Vermont but the record is in Maine, a same-named peak in Maine is not
  // verified by that page.
  const normalizedLocation = normalizedWords(location).join(" ");
  const locationAbbreviations = Object.entries(US_STATE_ABBREVIATIONS)
    .filter(([state]) => normalizedLocation.includes(state))
    .map(([, abbreviation]) => abbreviation);
  for (const match of primary.matchAll(/\(([^)]+)\)/g)) {
    const qualifier = normalizedWords(match[1]).filter(
      (word) => word.length >= 3 && !GENERIC_SUMMIT_NAME_TOKENS.has(word),
    );
    if (qualifier.length && !qualifier.every((word) => nameWords.includes(word))) {
      return false;
    }
  }
  for (const match of primary.matchAll(/,\s*([A-Z]{2})\b/g)) {
    const abbreviation = match[1].toLowerCase();
    if (!locationAbbreviations.includes(abbreviation)) return false;
  }
  return true;
}

function wikidataQid(value) {
  if (typeof value !== "string") return null;
  const match = value.match(/Q\d+/);
  return match ? match[0] : null;
}

function activityRecords(publishedPlaces, wikidataSites) {
  return publishedPlaces.map((place) => {
    const primary = place.activities?.[0] ?? "hiking";
    const group = GROUP_OF[primary] ?? "mountains-trails";
    const discipline = disciplineForActivity(primary);
    const candidates = [
      candidate(place.external?.website, "website", "Operator website", group),
      candidate(
        (place.sources ?? []).find((source) => source.kind === "official")?.url,
        "official",
        "Official source",
        group,
      ),
    ];
    const qid =
      wikidataQid(place.external?.wikidata) ??
      wikidataQid(
        (place.sources ?? []).find((source) => /wikidata\.org/i.test(source.url))?.url,
      );
    for (const url of wikidataSites.get(qid)?.officialSites ?? []) {
      candidates.push(candidate(url, "official", "Wikidata official website", group));
    }
    const { classified, accepted } = classifyCandidates(candidates);
    return {
      kind: "activity",
      key: place.slug,
      name: place.name,
      group,
      discipline,
      candidates,
      classified,
      accepted,
      sourceUrl: place.external?.website ?? null,
    };
  });
}

function climbingRecords(rows, wikidataSites) {
  return rows.map((row) => {
    const [name, key, , , , , , , , disciplines, auditCode] = row;
    const recordedClimbs = (disciplines ?? []).reduce(
      (sum, [, count]) => sum + (Number(count) || 0),
      0,
    );
    const recordedArea =
      auditCode === 1 && recordedClimbs >= MIN_RECORDED_CLIMBS;
    const candidates = [];
    if (/^\d+$/.test(key) && ([2, 3].includes(auditCode) || recordedArea)) {
      candidates.push(
        candidate(
          `https://www.mountainproject.com/area/${key}`,
          "project",
          "Mountain Project area",
          "climbing",
        ),
      );
    }
    const qid = null; // climbing rows do not carry a Wikidata QID
    for (const url of wikidataSites.get(qid)?.officialSites ?? []) {
      candidates.push(candidate(url, "official", "Wikidata official website", "climbing"));
    }
    const { classified, accepted } = classifyCandidates(candidates);
    return {
      kind: "climbing",
      key,
      name,
      group: "climbing",
      discipline: climbingDiscipline(row),
      excludedReason:
        auditCode === 1 && !recordedArea
          ? "recorded_climbs_below_minimum"
          : null,
      candidates,
      classified,
      accepted,
      sourceUrl: accepted[0]?.url ?? null,
    };
  });
}

function loadCaveSystems(rows, wikidataSites) {
  const groups = new Map();
  for (const row of rows) {
    const key = row[19];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const records = [];
  for (const [key, members] of groups) {
    const published = members.some(
      (row) => [0, 1, 6].includes(row[22]) && row[23] === 0,
    );
    if (!published) continue;
    const primary = members.find((row) => row[22] === 0) ?? members[0];
    const website = members.map((row) => row[8]).find(Boolean) ?? null;
    const qid =
      wikidataQid(primary[25]) ??
      wikidataQid(primary[10]) ??
      wikidataQid(members.find((row) => row[10])?.[10]);
    const candidates = [candidate(website, "website", "Cave operator website", "caving")];
    for (const url of wikidataSites.get(qid)?.officialSites ?? []) {
      candidates.push(candidate(url, "official", "Wikidata official website", "caving"));
    }
    const { classified, accepted } = classifyCandidates(candidates);
    const discipline =
      primary[22] === 0
        ? "show-caves"
        : primary[22] === 6
          ? "guided-caving"
          : "public-access-caves";
    records.push({
      kind: "cave",
      key,
      name: primary[21] || primary[0] || "Unnamed cave",
      group: "caving",
      discipline,
      candidates,
      classified,
      accepted,
      sourceUrl: website,
    });
  }
  return records;
}

function wikipediaTitle(value) {
  if (typeof value !== "string") return "";
  const match = /^https?:\/\/[^/]+\/wiki\/([^#?]+)/i.exec(value);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]).replaceAll("_", " ").trim();
  } catch {
    return "";
  }
}

function peakArticleTitle(peak, articleByQid) {
  const sourceTitle = wikipediaTitle(peak.sourceUrl);
  if (sourceTitle) return sourceTitle;
  const qid = wikidataQid(peak.qid ?? peak.sourceUrl);
  return articleByQid.get(qid) ?? "";
}

function peakRecords(records, wikidataSites, wikipediaLinks, articleByQid) {
  return records.map((peak) => {
    const candidates = [];
    const qid = wikidataQid(peak.qid ?? peak.sourceUrl);
    const articleTitle = peakArticleTitle(peak, articleByQid);
    for (const url of wikidataSites.get(qid)?.officialSites ?? []) {
      candidates.push(candidate(url, "official", "Wikidata official website", "mountains-trails"));
    }
    for (const url of wikipediaLinks.get(articleTitle)?.urls ?? []) {
      candidates.push(
        candidate(
          url,
          "reference",
          "Exact external link from the Wikipedia identity article",
          "mountains-trails",
        ),
      );
    }
    // Identity references are classified so the report can say why a summit
    // was not verified. They never become accepted doability sources.
    const articleUrl = articleTitle
      ? `https://en.wikipedia.org/wiki/${encodeURIComponent(articleTitle.replaceAll(" ", "_"))}`
      : null;
    for (const [url, label] of [
      [articleUrl, "Wikipedia summit article"],
      [peak.sourceUrl, "Wikidata identity item"],
      [peak.osmUrl, "OpenStreetMap feature"],
      [peak.elevationSourceUrl, "Elevation reference"],
    ]) {
      if (url) candidates.push(candidate(url, "reference", label, "mountains-trails"));
    }
    const externalLinkCount = wikipediaLinks.get(articleTitle)?.urls?.length ?? 0;
    const deduped = [...new Map(candidates.filter(Boolean).map((entry) => [entry.url, entry])).values()];
    const { classified, accepted } = classifyCandidates(deduped);
    return {
      kind: "peak",
      key: peak.slug,
      name: peak.name,
      location: peak.location ?? null,
      group: "mountains-trails",
      discipline: "peak-bagging",
      articleTitle: articleTitle || null,
      externalLinkCount,
      candidates: deduped,
      classified,
      accepted,
      sourceUrl: peak.sourceUrl ?? null,
    };
  });
}

function markdownTable(rows) {
  return [
    "| Discipline | Doability verified | Unverified | Top reason |",
    "| --- | ---: | ---: | --- |",
    ...rows.map(([discipline, counts]) => {
      const topReason = Object.entries(counts.reasons ?? {}).sort(
        (left, right) => right[1] - left[1],
      )[0];
      return `| ${discipline} | ${formatNumber(counts.verified)} | ${formatNumber(
        counts.unverified,
      )} | ${topReason ? `${topReason[0]} (${formatNumber(topReason[1])})` : "—"} |`;
    }),
  ].join("\n");
}

function summarize(records) {
  const byDiscipline = {};
  for (const record of records) {
    const entry = (byDiscipline[record.discipline] ??= {
      seen: 0,
      verified: 0,
      unverified: 0,
      reasons: {},
    });
    entry.seen += 1;
    if (record.verified) entry.verified += 1;
    else {
      entry.unverified += 1;
      const reason = record.reason ?? "unknown";
      entry.reasons[reason] = (entry.reasons[reason] ?? 0) + 1;
    }
  }
  return {
    seen: records.length,
    verified: records.filter((record) => record.verified).length,
    unverified: records.filter((record) => !record.verified).length,
    byDiscipline: Object.fromEntries(
      Object.entries(byDiscipline).sort((left, right) =>
        left[0].localeCompare(right[0]),
      ),
    ),
    reasons: reasonCounts(records),
  };
}

/* A cold checkout has no URL cache. Seed it from the committed evidence for
   already-shipped records so the weekly run does not recheck every shipped
   source and accidentally lose records to transient rate limits. The normal
   seven-day freshness rule still expires these entries. */
function seedCacheFromEvidence(cache) {
  let evidence;
  try {
    evidence = readJson(EVIDENCE_FILE);
  } catch {
    return;
  }
  let seeded = 0;
  for (const rows of Object.values(evidence.records ?? {})) {
    for (const [key, sourceUrl, checkedAt] of rows ?? []) {
      if (!key || !sourceUrl || !checkedAt || cache.urls[sourceUrl]) continue;
      cache.urls[sourceUrl] = {
        outcome: "ok",
        status: 200,
        finalUrl: sourceUrl,
        error: null,
        checkedAt,
      };
      seeded += 1;
    }
  }
  if (seeded) {
    console.log(
      `  seeded ${formatNumber(seeded)} shipped source checks from committed evidence`,
    );
  }
}

async function main() {
  const startedAt = new Date();
  console.log("POI doability verification");
  console.log(`  registry v${DOABILITY_REGISTRY_VERSION}; max age ${MAX_AGE_DAYS}d`);
  const build = buildActivityBundles();
  const activityPlaces = build.allPlaces;

  const climbingRows = [];
  for (const file of readdirSync(CLIMBING_DIR)
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number(left) - Number(right))) {
    climbingRows.push(...readJson(path.join(CLIMBING_DIR, file)));
  }
  const summitData = readJson(SUMMIT_FILE);
  const peakModule = await loadPeakModule();
  const peaks = peakModule?.ALL_PEAKS ?? summitData.records ?? [];
  const articleByQid = new Map(
    (summitData.records ?? [])
      .filter((record) => record.qid && record.article)
      .map((record) => [record.qid, record.article]),
  );

  const cache = readCache();
  seedCacheFromEvidence(cache);
  const caveRows = [];
  for (const file of readdirSync(CAVE_DIR)
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number(left) - Number(right))) {
    caveRows.push(...readJson(path.join(CAVE_DIR, file)));
  }
  const caveQids = caveRows
    .filter((row) => [0, 1, 6].includes(row[22]) && row[23] === 0)
    .flatMap((row) => [wikidataQid(row[10]), wikidataQid(row[25])])
    .filter(Boolean);
  const activityQids = activityPlaces
    .flatMap((place) => [
      wikidataQid(place.external?.wikidata),
      ...(place.sources ?? []).map((source) => wikidataQid(source.url)),
    ])
    .filter(Boolean);
  const peakQids = peaks
    .map((peak) => wikidataQid(peak.qid ?? peak.sourceUrl))
    .filter(Boolean);

  console.log(
    `  ${formatNumber(activityPlaces.length)} activity places, ${formatNumber(
      climbingRows.length,
    )} climbing rows, ${formatNumber(caveQids.length)} cave Wikidata ids, ${formatNumber(
      peaks.length,
    )} peaks`,
  );
  const wikidataSites = OFFLINE
    ? new Map()
    : await fetchWikidataOfficialSites(
        [...new Set([...activityQids, ...caveQids, ...peakQids])],
        { cache, maxAgeDays: 30, force: FORCE },
      );
  console.log(`  Wikidata official-site lookups: ${formatNumber(wikidataSites.size)}`);

  const wikipediaTitles = [
    ...new Set(
      peaks
        .map((peak) => peakArticleTitle(peak, articleByQid))
        .filter((title) => title && !title.includes("|")),
    ),
  ];
  const wikipediaLinks =
    OFFLINE || !ONLY.has("peak")
      ? new Map()
      : await fetchWikipediaExternalLinks(wikipediaTitles, {
          cache,
          maxAgeDays: 30,
          force: FORCE,
        });
  writeCache(cache);
  console.log(
    `  Wikipedia identity articles with external-link discovery: ${formatNumber(
      wikipediaLinks.size,
    )}/${formatNumber(wikipediaTitles.length)}`,
  );

  let activities = ONLY.has("activity") ? activityRecords(activityPlaces, wikidataSites) : [];
  let climbing = ONLY.has("climbing") ? climbingRecords(climbingRows, wikidataSites) : [];
  let caves = ONLY.has("cave")
    ? loadCaveSystems(caveRows, wikidataSites)
    : [];
  let peakList = ONLY.has("peak")
    ? peakRecords(peaks, wikidataSites, wikipediaLinks, articleByQid)
    : [];

  const urls = [
    ...activities,
    ...climbing,
    ...caves,
    ...peakList,
  ].flatMap((record) => record.accepted.map((entry) => entry.url));
  const uniqueUrls = [...new Set(urls)];
  console.log(`  accepted source URLs: ${formatNumber(uniqueUrls.length)}`);

  let results = new Map();
  if (!OFFLINE && uniqueUrls.length) {
    const limited = MAX_URLS > 0 ? uniqueUrls.slice(0, MAX_URLS) : uniqueUrls;
    results = await checkUrls(limited, {
      cache,
      maxAgeDays: MAX_AGE_DAYS,
      force: FORCE,
      intervalMs: 100,
      concurrency: 8,
      log: (message) => {
        console.log(`  ${message}`);
        // Persist progress so a killed run resumes from the cache instead of
        // refetching every URL from the beginning.
        if (/checked \d+\//.test(message)) writeCache(cache);
      },
    });
    writeCache(cache);
  }

  const peakLiveUrls = peakList.flatMap((record) =>
    record.accepted
      .filter((entry) => results.get(entry.url)?.outcome === "ok")
      .map((entry) => entry.url),
  );
  const pageTitles = await fetchPageTitles([...new Set(peakLiveUrls)], {
    cache,
    maxAgeDays: 7,
    force: FORCE,
    intervalMs: 140,
    concurrency: 4,
  });
  writeCache(cache);
  const peakIdentity = new Map();
  for (const record of peakList) {
    for (const entry of record.accepted) {
      const page = pageTitles.get(entry.url);
      if (!page) continue;
      peakIdentity.set(`${record.key}\u0000${entry.url}`, {
        match: pageTitleMatchesPeak(page.title, record.name, record.location ?? ""),
        title: page.title,
      });
    }
  }
  const identityNetworkChecks = [...pageTitles.values()].filter(
    (entry) => !entry.cacheHit,
  ).length;

  const all = [...activities, ...climbing, ...caves, ...peakList];
  for (const record of all) {
    const verdict = verdictFor(
      record,
      record.classified,
      record.accepted,
      results,
      peakIdentity,
    );
    Object.assign(record, verdict);
  }

  const activitySummary = summarize(activities);
  const climbingSummary = summarize(climbing);
  const caveSummary = summarize(caves);
  const peakSummary = summarize(peakList);
  const totals = {
    seen: all.length,
    verified: all.filter((record) => record.verified).length,
    unverified: all.filter((record) => !record.verified).length,
  };
  const networkChecks = [...results.values()].filter((entry) => !entry.cacheHit).length;
  const cacheHits = [...results.values()].filter((entry) => entry.cacheHit).length;

  const categories = {
    activities: activitySummary,
    climbing: climbingSummary,
    caves: caveSummary,
    peaks: peakSummary,
  };
  const reasons = mergeCounts(
    activitySummary.reasons,
    climbingSummary.reasons,
    caveSummary.reasons,
    peakSummary.reasons,
  );
  const sourceClasses = {};
  for (const record of all) {
    if (!record.verified) continue;
    sourceClasses[record.sourceClass] = (sourceClasses[record.sourceClass] ?? 0) + 1;
  }

  const report = {
    version: 1,
    registryVersion: DOABILITY_REGISTRY_VERSION,
    generatedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    command: "npm run verify:doability",
    definition: DOABILITY_DEFINITION,
    sourceRegistry: SOURCE_REGISTRY,
    totals,
    categories,
    reasons,
    sourceClasses,
    fetch: {
      acceptedUrls: uniqueUrls.length,
      checkedUrls: results.size,
      networkChecks,
      identityChecks: pageTitles.size,
      identityNetworkChecks,
      cacheHits,
      maxAgeDays: MAX_AGE_DAYS,
      rateLimitMs: 140,
      concurrency: 6,
      offline: OFFLINE,
    },
    samples: {
      verified: all
        .filter((record) => record.verified)
        .slice(0, 8)
        .map((record) => ({
          kind: record.kind,
          key: record.key,
          name: record.name,
          discipline: record.discipline,
          sourceClass: record.sourceClass,
          sourceUrl: record.sourceUrl,
        })),
      unverified: all
        .filter((record) => !record.verified)
        .slice(0, 8)
        .map((record) => ({
          kind: record.kind,
          key: record.key,
          name: record.name,
          discipline: record.discipline,
          reason: record.reason,
          sourceUrl: record.sourceUrl,
        })),
    },
  };

  const verdicts = {
    version: 1,
    registryVersion: DOABILITY_REGISTRY_VERSION,
    generatedAt: startedAt.toISOString(),
    fields: ["id", "verified", "reason", "evidenceUrl", "checkedAt"],
    types: {
      activities: "activity",
      climbing: "climbing",
      caves: "cave",
      peaks: "peak",
    },
    totals,
    records: {
      activities: activities.map((record) => [
        record.key,
        record.verified ? 1 : 0,
        record.reason,
        record.sourceUrl,
        record.checkedAt,
      ]),
      climbing: climbing.map((record) => [
        record.key,
        record.verified ? 1 : 0,
        record.reason,
        record.sourceUrl,
        record.checkedAt,
      ]),
      caves: caves.map((record) => [
        record.key,
        record.verified ? 1 : 0,
        record.reason,
        record.sourceUrl,
        record.checkedAt,
      ]),
      peaks: peakList.map((record) => [
        record.key,
        record.verified ? 1 : 0,
        record.reason,
        record.sourceUrl,
        record.checkedAt,
      ]),
    },
  };

  const manifest = {
    version: 1,
    registryVersion: DOABILITY_REGISTRY_VERSION,
    generatedAt: report.generatedAt,
    definition: DOABILITY_DEFINITION,
    counts: {
      activity: activitySummary,
      climbing: climbingSummary,
      cave: caveSummary,
      peak: peakSummary,
      totals,
    },
    verified: {
      activity: activities.filter((record) => record.verified).map((record) => record.key),
      climbing: climbing.filter((record) => record.verified).map((record) => record.key),
      cave: caves.filter((record) => record.verified).map((record) => record.key),
      peak: peakList.filter((record) => record.verified).map((record) => record.key),
    },
    /** Exact outbound pages for verified summits, used by the detail page. */
    sources: {
      peak: Object.fromEntries(
        peakList
          .filter((record) => record.verified)
          .map((record) => [
            record.key,
            {
              url: record.sourceUrl,
              class: record.sourceClass,
              label: record.sourceLabel,
              checkedAt: record.checkedAt,
            },
          ]),
      ),
    },
    reasons,
  };

  /* Compact, committed evidence for exactly the shipped records. The
     per-record verdict file stays a large ignored working artifact; this
     smaller map lets a cold checkout run `verify:shipped` without refetching
     or trusting a missing generated file. */
  const shippedEvidence = (records) =>
    records
      .filter((record) => record.verified)
      .map((record) => [
        record.key,
        record.sourceUrl,
        record.checkedAt,
        record.sourceClass ?? null,
        record.sourceLabel ?? null,
      ]);
  const evidence = {
    version: 1,
    registryVersion: DOABILITY_REGISTRY_VERSION,
    definition: DOABILITY_DEFINITION,
    fields: ["id", "sourceUrl", "checkedAt", "sourceClass", "sourceLabel"],
    records: {
      activities: shippedEvidence(activities),
      climbing: shippedEvidence(climbing),
      caves: shippedEvidence(caves),
      peaks: shippedEvidence(peakList),
    },
  };

  /* A network-wide transport failure is not evidence that every source is
     gone: it means the check itself did not run. Keep the previous gate and
     fail the job instead of republishing a zero-verified catalogue. */
  const liveChecks = [...results.values()].filter((entry) => !entry.cacheHit);
  const transportFailures = liveChecks.filter(
    (entry) => entry.outcome === "failed" && !Number(entry.status),
  ).length;
  const networkBlocked =
    liveChecks.length > 0 && transportFailures === liveChecks.length;

  /* A partial pass must never replace the fail-closed client gate with a
     subset: --offline, --max-urls and --only exist for debugging counts and
     sampling. A pipeline that cannot check the network reports unverified and
     fails loudly rather than writing a gate that claims zero verification. */
  const partialRun = OFFLINE || MAX_URLS > 0 || ONLY.size !== 4;
  const failedRun = partialRun || networkBlocked;
  mkdirSync(path.dirname(RUN_FILE), { recursive: true });
  writeFileSync(
    RUN_FILE,
    `${JSON.stringify(
      {
        version: 1,
        command: "npm run verify:doability",
        generatedAt: report.generatedAt,
        finishedAt: report.finishedAt,
        offline: OFFLINE,
        partial: partialRun,
        networkBlocked,
        maxUrls: MAX_URLS,
        totals,
        categories,
        reasons,
        fetch: report.fetch,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  if (failedRun) {
    const reason = OFFLINE
      ? "offline mode"
      : MAX_URLS > 0
        ? `--max-urls=${MAX_URLS} bounds the checks`
        : ONLY.size !== 4
          ? "--only skipped record families"
          : "every live source check failed at the transport layer";
    console.error(
      `  Verification INCOMPLETE: ${reason}. ${formatNumber(
        totals.unverified,
      )} records are unverified and none may be counted as verified. No client gate was written; the previous gate is unchanged.`,
    );
    process.exitCode = 1;
  } else {
    writeJson(VERDICTS_FILE, verdicts);
    writeJson(EVIDENCE_FILE, evidence);
    writeJson(REPORT_JSON, report);
    writeJson(MANIFEST_FILE, manifest);

    const removedRecords = [];
    for (const [category, rows] of Object.entries(verdicts.records)) {
      const type = verdicts.types[category];
      for (const row of rows) {
        if (row[1] === 1) continue;
        removedRecords.push({
          id: row[0],
          type,
          reason: row[2],
          evidenceUrl: row[3] ?? null,
          checkedAt: row[4] ?? null,
        });
      }
    }
    const removedByReason = removedRecords.reduce((counts, record) => {
      const key = `${record.type}:${record.reason}`;
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {});
    const removedByType = removedRecords.reduce((counts, record) => {
      counts[record.type] = (counts[record.type] ?? 0) + 1;
      return counts;
    }, {});
    writeJson(PRUNE_FILE, {
      version: 1,
      generatedAt: report.generatedAt,
      command: "npm run verify:doability",
      fields: ["id", "type", "reason", "evidenceUrl", "checkedAt"],
      totals: {
        seen: totals.seen,
        shipped: totals.verified,
        removed: totals.unverified,
      },
      removedByType,
      removedByReason: Object.fromEntries(
        Object.entries(removedByReason).sort((left, right) => right[1] - left[1]),
      ),
      records: removedRecords,
    });

    try {
      const { applyDoabilityGate } = await import(
        "./apply-doability-gate.mjs"
      );
      applyDoabilityGate();
      const { execFileSync } = await import("node:child_process");
      execFileSync(process.execPath, ["scripts/verify-shipped-doability.mjs"], {
        stdio: "inherit",
        env: process.env,
      });
    } catch (error) {
      console.error(
        `  Shipped gate failed: ${
          error instanceof Error ? error.message : error
        }`,
      );
      process.exitCode = 1;
    }
  }

  const lines = [
    `# POI doability verification`,
    "",
    `Generated: ${report.generatedAt}`,
    `Command: \`${report.command}\``,
    `Registry: v${DOABILITY_REGISTRY_VERSION}`,
    "",
    `## Definition`,
    "",
    DOABILITY_DEFINITION,
    "",
    `## Totals`,
    "",
    `- ${formatNumber(totals.seen)} records evaluated`,
    `- ${formatNumber(totals.verified)} doability-verified`,
    `- ${formatNumber(
      totals.unverified,
    )} unverified — excluded from every client payload, map layer, printed list and direct detail route, including summits`,
    `- ${formatNumber(networkChecks)} live URL checks, ${formatNumber(cacheHits)} reused from cache`,
    "",
    `## By category`,
    "",
    "| Category | Verified | Unverified |",
    "| --- | ---: | ---: |",
    ...Object.entries(categories).map(
      ([name, summary]) =>
        `| ${name} | ${formatNumber(summary.verified)} | ${formatNumber(
          summary.unverified,
        )} |`,
    ),
    "",
    `## Activity disciplines`,
    "",
    markdownTable(Object.entries(activitySummary.byDiscipline)),
    "",
    `## Climbing disciplines`,
    "",
    markdownTable(Object.entries(climbingSummary.byDiscipline)),
    "",
    `## Cave disciplines`,
    "",
    markdownTable(Object.entries(caveSummary.byDiscipline)),
    "",
    `## Summit disciplines`,
    "",
    markdownTable(Object.entries(peakSummary.byDiscipline)),
    "",
    `## Retained reference-only surfaces`,
    "",
    `No summit without a live exact doability source is exposed as a doable place on the map, in the summit catalogue, in search, in publisher-list rows or at a direct detail URL. Publisher-list records at /lists/:slug remain available as explicitly labelled publisher metadata, not as activity places: they render verified members only, and an empty list shows "All 0 peaks" with the non-doable note and no member links. Wikipedia, Wikidata and OpenStreetMap are discovery/identity candidates only. Range pages are built from verified summits only.`,
    "",
    `## Top failure reasons`,
    "",
    "| Reason | Records |",
    "| --- | ---: |",
    ...Object.entries(reasons)
      .slice(0, 20)
      .map(([reason, count]) => `| ${reason} | ${formatNumber(count)} |`),
    "",
    `## Source classes used by verified records`,
    "",
    "| Class | Records |",
    "| --- | ---: |",
    ...Object.entries(sourceClasses)
      .sort((left, right) => right[1] - left[1])
      .map(
        ([sourceClass, count]) =>
          `| ${SOURCE_CLASS_LABELS[sourceClass] ?? sourceClass} | ${formatNumber(
            count,
          )} |`,
      ),
    "",
    `## Incremental operation`,
    "",
    `A second run with the same cache and \`--max-age-days=${MAX_AGE_DAYS}\` reuses prior verdicts instead of refetching. Use \`--force\` to recheck every accepted URL. The weekly job is \`npm run curate:weekly\`.`,
    "",
    `Verdicts: \`${path.relative(ROOT, VERDICTS_FILE)}\`; machine report: \`${path.relative(
      ROOT,
      REPORT_JSON,
    )}\`; public gate: \`${path.relative(ROOT, MANIFEST_FILE)}\`.`,
    "",
  ];
  if (!failedRun) {
    writeFileSync(REPORT_MD, lines.join("\n"), "utf8");
    writeFileSync(PUBLIC_REPORT, lines.join("\n"), "utf8");
  }

  console.log("");
  console.log(
    `  ${formatNumber(totals.seen)} seen · ${formatNumber(
      totals.verified,
    )} verified · ${formatNumber(totals.unverified)} unverified`,
  );
  for (const [name, summary] of Object.entries(categories)) {
    console.log(
      `  ${name}: ${formatNumber(summary.verified)} verified / ${formatNumber(
        summary.unverified,
      )} unverified`,
    );
  }
  console.log(
    `  live checks: ${formatNumber(networkChecks)}; cache hits: ${formatNumber(
      cacheHits,
    )}`,
  );
  console.log("  top reasons:");
  for (const [reason, count] of Object.entries(reasons).slice(0, 8)) {
    console.log(`    ${reason}: ${formatNumber(count)}`);
  }
  if (!failedRun) console.log(`  Wrote ${path.relative(ROOT, REPORT_MD)}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
