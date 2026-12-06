#!/usr/bin/env node
/**
 * Weekly activity-candidate harvest.
 *
 * This job never publishes a candidate. It searches Wikipedia for one
 * destination per activity, normalizes the results into candidate records,
 * and runs the exact same live `checkActivitySources` gate used by
 * `npm run audit:activities`. Accepted candidates are review material; rejected
 * candidates are written only to the report.
 *
 * Report: artifacts/activity-curation-report.json
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  checkActivitySources,
  fetchSource,
  fetchWikipediaPageInfo,
} from "./lib/activity-source-check.mjs";
import { slugify } from "./lib/slugify.mjs";

const DATA_FILE = "data/activity-places.json";
const GENERATED_FILE = "data/activity-osm-places.json";
const REPORT_FILE = path.join("artifacts", "activity-curation-report.json");
const HARVEST_FILE = path.join("artifacts", "activity-curation-harvest.json");
const CACHE_FILE = path.join("data", "activity-curation-cache.json");
const LIMIT = Math.max(1, Math.min(50, Number(process.env.ACTIVITY_CURATION_LIMIT ?? 30)));
const MAX_AGE_DAYS = Math.max(
  1,
  Math.min(365, Number(process.env.ACTIVITY_CURATION_MAX_AGE_DAYS ?? 7)),
);
const FORCE = process.env.ACTIVITY_CURATION_FORCE === "1";
const TODAY = new Date().toISOString().slice(0, 10);

function readCache() {
  try {
    const value = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
    return {
      version: 1,
      queries: value.queries && typeof value.queries === "object" ? value.queries : {},
      metadata: value.metadata && typeof value.metadata === "object" ? value.metadata : {},
      sourceChecks:
        value.sourceChecks && typeof value.sourceChecks === "object"
          ? value.sourceChecks
          : {},
    };
  } catch {
    return { version: 1, queries: {}, metadata: {}, sourceChecks: {} };
  }
}

function writeCache(cache) {
  mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  writeFileSync(CACHE_FILE, `${JSON.stringify(cache, null, 2)}\n`);
}

function fresh(entry) {
  if (!entry?.checkedAt) return false;
  const checked = Date.parse(entry.checkedAt);
  return Number.isFinite(checked) && Date.now() - checked <= MAX_AGE_DAYS * 86_400_000;
}

const ACTIVITIES = [
  { id: "kayaking", label: "Kayaking", query: "kayaking river" },
  { id: "canoeing", label: "Canoeing", query: "canoe route" },
  { id: "whitewater", label: "Whitewater", query: "whitewater rafting" },
  { id: "rafting", label: "Rafting", query: "rafting river" },
  { id: "stand-up-paddleboarding", label: "Stand-up paddleboarding", query: "stand up paddleboarding" },
  { id: "canyoning", label: "Canyoning", query: "canyoning" },
  { id: "freediving", label: "Freediving", query: "freediving site" },
  { id: "snorkeling", label: "Snorkeling", query: "snorkeling site" },
  { id: "open-water-swimming", label: "Open-water swimming", query: "open water swimming" },
  { id: "tubing", label: "Tubing", query: "river tubing" },
  { id: "surfing", label: "Surfing", query: "surf break" },
  { id: "scuba-diving", label: "Scuba diving", query: "dive site" },
  { id: "hiking", label: "Hiking", query: "hiking trail" },
  { id: "trekking", label: "Trekking", query: "trekking route" },
  { id: "backpacking", label: "Backpacking", query: "backpacking trail" },
  { id: "scrambling", label: "Scrambling", query: "scrambling route" },
  { id: "mountaineering", label: "Mountaineering", query: "mountaineering route" },
  { id: "trail-running", label: "Trail running", query: "trail running route" },
  { id: "alpine-skiing", label: "Alpine skiing", query: "alpine ski run" },
  { id: "backcountry-skiing", label: "Backcountry skiing", query: "backcountry skiing" },
  { id: "snowboarding", label: "Snowboarding", query: "snow park" },
  { id: "ski-touring", label: "Ski touring", query: "ski touring route" },
  { id: "cross-country-skiing", label: "Cross-country skiing", query: "cross-country ski trail" },
  { id: "snowshoeing", label: "Snowshoeing", query: "snowshoe trail" },
  { id: "sledding", label: "Sledding", query: "sledding hill" },
  { id: "horse-riding", label: "Horse riding", query: "bridleway" },
  { id: "mountain-biking", label: "Mountain biking", query: "mountain bike trail" },
  { id: "bikepacking", label: "Bikepacking", query: "bikepacking route" },
  { id: "cycling", label: "Cycling", query: "cycle route" },
  { id: "road-cycling", label: "Road cycling", query: "road cycling route" },
  { id: "gravel-cycling", label: "Gravel cycling", query: "gravel cycling route" },
  { id: "via-ferrata", label: "Via ferrata", query: "via ferrata" },
  { id: "paragliding", label: "Paragliding", query: "paragliding launch" },
  { id: "hang-gliding", label: "Hang gliding", query: "hang gliding launch" },
];

const GENERIC_TITLE =
  /^(kayaking|kayak|whitewater|white water|tubing|surfing|surf|scuba diving|scuba|dive site|diving site|hiking|hike|backpacking|alpine skiing|alpine ski|downhill ski|snowboarding|snowboard|snow park|ski touring|skitour|backcountry ski|cross-country ski|nordic ski|snowshoeing|horse riding|horse|bridleway|riding route|equestrian|mountain biking|mountain bike|bikepacking|cycling|cycle|via ferrata|canoeing|canoe|rafting|raft|stand[- ]up paddleboarding|paddleboarding|canyoning|freediving|free diving|snorkeling|snorkelling|open[- ]water swimming|trail running|scrambling|mountaineering|trekking|paragliding|hang[- ]gliding|road cycling|gravel cycling)\b/i;
const SETTLEMENT_DESCRIPTION =
  /^(city|town|township|village|municipality|county|district|province|census-designated place|unincorporated community|human settlement|neighbourhood|neighborhood|suburb)\b/i;
const NON_PLACE_DESCRIPTION =
  /\b(list of|film|album|song|book|company|organisation|organization|club|resort|hotel|hostel|restaurant|cafe|café|library|museum|university|school|airport|railway station|church|building|sports venue|venue|stadium|arena|ski area|ski hill|tourist attraction|government institute|institute|walkway|boardwalk)\b/i;
const FACILITY_TITLE =
  /\b(lodge|hotel|motel|hostel|restaurant|cafe|café|parking|rental|resort|campground|visitor cent(?:er|re)|water ?park|theme park|amusement|bikepark|bike park|trail cent(?:er|re)|ski (?:area|hill|club|and bike)|nordic ski|dive\s*(?:centre|center|school|shop|club|resort)|riding\s*(?:school|centre|center|stable|club)|equestrian\s*cent(?:er|re)|hut|haus|inn)\b/i;
const EDITORIAL_TITLE = /\b(list of|outline of|index of|history of|geography of)\b/i;

function normalize(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function canonicalWikipediaTitle(url) {
  const match = /^https:\/\/en\.wikipedia\.org\/wiki\/([^#?]+)/.exec(url ?? "");
  if (!match) return "";
  return decodeURIComponent(match[1]).replaceAll("_", " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function writeReport(report) {
  mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  writeFileSync(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`);
}

async function search(activity, cache, counters) {
  const cacheKey = `${activity.id}:${LIMIT}`;
  const cached = cache.queries[cacheKey];
  if (!FORCE && fresh(cached)) {
    counters.searchHits += 1;
    return cached.pages;
  }
  counters.searchMisses += 1;
  const url = new URL("https://en.wikipedia.org/w/rest.php/v1/search/page");
  url.searchParams.set("q", activity.query);
  url.searchParams.set("limit", String(LIMIT));
  const response = await fetchSource(url, { accept: "application/json" });
  if (!response.ok) throw new Error(`Wikipedia search returned ${response.status} for ${activity.id}`);
  const data = await response.json();
  const pages = Array.isArray(data.pages) ? data.pages : [];
  cache.queries[cacheKey] = {
    checkedAt: new Date().toISOString(),
    query: activity.query,
    limit: LIMIT,
    pages,
  };
  /* Persist each response immediately so one failed activity does not throw
     away the searches that already succeeded. */
  writeCache(cache);
  await new Promise((resolve) => setTimeout(resolve, 500));
  return pages;
}

async function main() {
  const cache = readCache();
  const counters = {
    searchHits: 0,
    searchMisses: 0,
    metadataHits: 0,
    metadataMisses: 0,
    sourceCheckHits: 0,
    sourceCheckMisses: 0,
  };
  const curated = JSON.parse(readFileSync(DATA_FILE, "utf8"));
  if (!Array.isArray(curated.places)) throw new Error("activity-places.json has no places array");
  const generated = JSON.parse(readFileSync(GENERATED_FILE, "utf8"));
  if (!Array.isArray(generated.places)) throw new Error("activity-osm-places.json has no places array");
  const curatedCount = curated.places.length;
  const generatedNames = new Set(
    generated.places.map((place) => normalize(String(place.name ?? ""))),
  );
  const curatedTitles = new Set();
  for (const place of curated.places) {
    for (const source of place.sources ?? []) {
      const title = canonicalWikipediaTitle(source.url);
      if (title) curatedTitles.add(title);
    }
  }

  const harvested = [];
  const skippedExisting = [];
  const rejected = [];
  const rawByActivity = Object.fromEntries(ACTIVITIES.map((activity) => [activity.id, 0]));
  const seen = new Set();

  for (const activity of ACTIVITIES) {
    const pages = await search(activity, cache, counters);
    for (const page of pages) {
      const title = typeof page.title === "string" ? page.title.trim() : "";
      const key = typeof page.key === "string" ? page.key : "";
      if (!title || !key) {
        rejected.push({ name: title || key || "(untitled)", activity: activity.id, stage: "harvest", reason: "search result has no usable title or page key" });
        continue;
      }
      const sourceUrl = `https://en.wikipedia.org/wiki/${key}`;
      const canonical = canonicalWikipediaTitle(sourceUrl);
      const identityKey = `${activity.id}|${canonical}`;
      if (seen.has(identityKey)) continue;
      seen.add(identityKey);

      if (curatedTitles.has(canonical) || generatedNames.has(normalize(title))) {
        skippedExisting.push({ name: title, activity: activity.id, sourceUrl });
        continue;
      }
      rawByActivity[activity.id] += 1;

      const description = typeof page.description === "string" ? page.description.trim() : "";
      if (GENERIC_TITLE.test(title) || EDITORIAL_TITLE.test(title) || FACILITY_TITLE.test(title)) {
        rejected.push({ name: title, activity: activity.id, sourceUrl, stage: "identity", reason: "title is an activity, list or facility rather than a destination" });
        continue;
      }
      if (description && SETTLEMENT_DESCRIPTION.test(description)) {
        rejected.push({ name: title, activity: activity.id, sourceUrl, stage: "identity", reason: `description identifies a settlement rather than a destination: “${description}”` });
        continue;
      }
      if (description && NON_PLACE_DESCRIPTION.test(description)) {
        rejected.push({ name: title, activity: activity.id, sourceUrl, stage: "identity", reason: `description identifies a list, facility or venue rather than a destination: “${description}”` });
        continue;
      }
      if (description && /mountain range/i.test(description) && !/\(mountain\)/i.test(title)) {
        rejected.push({ name: title, activity: activity.id, sourceUrl, stage: "identity", reason: `description is a broad range rather than a specific destination: “${description}”` });
        continue;
      }

      harvested.push({
        name: title,
        activity: activity.id,
        sourceUrl,
        sourceKey: key,
        description,
      });
    }
  }
  writeCache(cache);

  const metadata = new Map();
  const metadataTitles = [
    ...new Set(harvested.map((candidate) => candidate.name)),
  ];
  const pendingMetadata = [];
  for (const title of metadataTitles) {
    const entry = cache.metadata[title];
    if (!FORCE && fresh(entry)) {
      metadata.set(title, entry.info);
      counters.metadataHits += 1;
    } else {
      pendingMetadata.push(title);
    }
  }
  if (pendingMetadata.length) {
    counters.metadataMisses += pendingMetadata.length;
    const fetched = await fetchWikipediaPageInfo(pendingMetadata);
    for (const title of pendingMetadata) {
      const info = fetched.get(title) ?? null;
      metadata.set(title, info);
      cache.metadata[title] = {
        checkedAt: new Date().toISOString(),
        info,
      };
    }
  }
  writeCache(cache);
  const normalized = [];
  const usedSlugs = new Set();
  for (const candidate of harvested) {
    const info = metadata.get(candidate.name);
    if (!info) {
      rejected.push({ name: candidate.name, activity: candidate.activity, sourceUrl: candidate.sourceUrl, stage: "identity", reason: "Wikipedia page did not resolve during metadata lookup" });
      continue;
    }
    if (typeof info.lat !== "number" || typeof info.lon !== "number" || (info.lat === 0 && info.lon === 0)) {
      rejected.push({ name: candidate.name, activity: candidate.activity, sourceUrl: candidate.sourceUrl, stage: "identity", reason: "Wikipedia page has no usable coordinate" });
      continue;
    }
    /* Two source articles can share a display title (for example a town and
       a feature of the same name). A suffix keeps each review row addressable
       and prevents one candidate's source verdict from landing on another. */
    const baseSlug = `${slugify(candidate.name)}-${candidate.activity}`;
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(slug);
    normalized.push({
      ...candidate,
      lat: info.lat,
      lon: info.lon,
      wikibaseItem: info.wikibaseItem ?? null,
      slug,
      summary: candidate.description || `A candidate ${candidate.activity.replaceAll("-", " ")} destination in its source article.`,
      access: "Candidate only. Check access, permits, conditions and closures with the land manager or a current guide before publishing.",
    });
  }

  let sourceIssues = [];
  let sourceStats = { wikiTitles: 0, osmElements: 0, officialPages: 0, primaryKinds: {} };
  if (normalized.length) {
    const checkInput = normalized.map((candidate) => ({
      slug: candidate.slug,
      name: candidate.name,
      activities: [candidate.activity],
      country: "Unknown",
      region: "Unknown",
      lat: candidate.lat,
      lon: candidate.lon,
      summary: candidate.summary,
      access: candidate.access,
      checkedAt: TODAY,
      sources: [{
        label: "Wikipedia",
        url: candidate.sourceUrl,
        license: "CC BY-SA 4.0",
        kind: "reference",
      }],
    }));
    /* `checkedAt` is the report date, not part of the evidence. Hashing it
       would miss the cache on the first run of every day and defeat
       MAX_AGE_DAYS. */
    const stableInput = checkInput.map(
      ({ checkedAt: _checkedAt, ...candidate }) => candidate,
    );
    const cacheKey = createHash("sha256")
      .update(JSON.stringify(stableInput))
      .digest("hex");
    /* Adopt an entry written before this key became date-independent, so an
       upgrade does not force one redundant network pass. */
    const legacyKey = createHash("sha256")
      .update(JSON.stringify(checkInput))
      .digest("hex");
    let cachedCheck = cache.sourceChecks[cacheKey];
    if (!cachedCheck && legacyKey !== cacheKey) {
      cachedCheck = cache.sourceChecks[legacyKey];
      if (cachedCheck) {
        cache.sourceChecks[cacheKey] = cachedCheck;
        delete cache.sourceChecks[legacyKey];
      }
    }
    if (!FORCE && fresh(cachedCheck)) {
      counters.sourceCheckHits += 1;
      sourceIssues = cachedCheck.issues;
      sourceStats = cachedCheck.stats;
    } else {
      counters.sourceCheckMisses += 1;
      const checked = await checkActivitySources(checkInput);
      sourceIssues = checked.issues;
      sourceStats = checked.stats;
      cache.sourceChecks[cacheKey] = {
        checkedAt: new Date().toISOString(),
        candidateCount: checkInput.length,
        issues: sourceIssues,
        stats: sourceStats,
      };
      writeCache(cache);
    }
    const fatal = sourceIssues.find((issue) => issue.slug.startsWith("("));
    if (fatal) throw new Error(`live source verification failed: ${fatal.message}`);
  }

  const issueBySlug = new Map();
  for (const issue of sourceIssues) {
    if (issue.slug.startsWith("(")) continue;
    const current = issueBySlug.get(issue.slug) ?? [];
    current.push(issue.message);
    issueBySlug.set(issue.slug, current);
  }

  const accepted = [];
  for (const candidate of normalized) {
    const messages = issueBySlug.get(candidate.slug);
    if (messages?.length) {
      rejected.push({
        name: candidate.name,
        activity: candidate.activity,
        sourceUrl: candidate.sourceUrl,
        stage: "source",
        reason: messages.join("; "),
      });
      continue;
    }
    accepted.push({
      slug: candidate.slug,
      name: candidate.name,
      activity: candidate.activity,
      country: null,
      region: null,
      lat: candidate.lat,
      lon: candidate.lon,
      description: candidate.description,
      summary: candidate.summary,
      access: candidate.access,
      checkedAt: TODAY,
      wikibaseItem: candidate.wikibaseItem,
      sourceUrl: candidate.sourceUrl,
      sources: [{
        label: "Wikipedia",
        url: candidate.sourceUrl,
        license: "CC BY-SA 4.0",
        kind: "reference",
      }],
      review: "Add country, region and access notes, then re-run the live audit before merging into data/activity-places.json. This job never writes that file.",
    });
  }

  const byActivity = Object.fromEntries(ACTIVITIES.map((activity) => [activity.id, {
    harvested: rawByActivity[activity.id],
    normalized: 0,
    skippedExisting: 0,
    accepted: 0,
    rejected: 0,
  }]));
  for (const item of normalized) byActivity[item.activity].normalized += 1;
  for (const item of skippedExisting) byActivity[item.activity].skippedExisting += 1;
  for (const item of accepted) byActivity[item.activity].accepted += 1;
  for (const item of rejected) byActivity[item.activity].rejected += 1;

  const reasonCounts = {};
  for (const item of rejected) {
    reasonCounts[item.stage] = (reasonCounts[item.stage] ?? 0) + 1;
  }

  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    curatedPlaces: curatedCount,
    curatedUnchanged: true,
    pipeline: {
      queries: Object.fromEntries(ACTIVITIES.map((activity) => [activity.id, activity.query])),
      limitPerActivity: LIMIT,
      verification: "scripts/lib/activity-source-check.mjs checkActivitySources; title removed before activity matching",
      publishesCandidates: false,
    },
    summary: {
      harvested: Object.values(rawByActivity).reduce((total, count) => total + count, 0),
      normalized: normalized.length,
      skippedExisting: skippedExisting.length,
      accepted: accepted.length,
      rejected: rejected.length,
      rejectedByStage: reasonCounts,
      source: sourceStats,
      cache: { ...counters, maxAgeDays: MAX_AGE_DAYS, force: FORCE },
    },
    byActivity,
    skippedExisting,
    accepted,
    rejected,
  };
  writeReport(report);
  mkdirSync(path.dirname(HARVEST_FILE), { recursive: true });
  writeFileSync(
    HARVEST_FILE,
    `${JSON.stringify(
      {
        version: 1,
        generatedAt: report.generatedAt,
        pipeline: report.pipeline,
        summary: report.summary,
        harvested,
        normalized,
      },
      null,
      2,
    )}\n`,
  );
  writeCache(cache);

  console.log(`Weekly activity curation: ${curatedCount} curated places unchanged; ${report.summary.harvested} new candidates harvested (${skippedExisting.length} already curated).`);
  for (const activity of ACTIVITIES) {
    const row = byActivity[activity.id];
    console.log(`${activity.id}: harvested ${row.harvested}, accepted ${row.accepted}, rejected ${row.rejected}, skipped existing ${row.skippedExisting}`);
  }
  console.log(`Accepted ${accepted.length}; rejected ${rejected.length} (${Object.entries(reasonCounts).map(([stage, total]) => `${stage} ${total}`).join(", ") || "none"}).`);
  console.log(`Harvest: ${HARVEST_FILE}`);
  console.log(`Report: ${REPORT_FILE}`);
  console.log(
    `Cache: ${counters.searchHits} search hits, ${counters.metadataHits} metadata hits, ${counters.sourceCheckHits} source-check hits; ${counters.searchMisses + counters.metadataMisses + counters.sourceCheckMisses} network phases.`,
  );
  console.log("No candidate was written into the curated catalogue.");
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  writeReport({
    version: 1,
    generatedAt: new Date().toISOString(),
    error: message,
    curatedUnchanged: true,
    accepted: [],
    rejected: [],
  });
  console.error(`Activity curation failed: ${message}`);
  process.exitCode = 1;
}
