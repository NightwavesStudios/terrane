/**
 * Refresh the independent identity check for the climbing catalogue.
 *
 * This is a curation pass, not a route or access check. A record is verified
 * when its cleaned name is the exact English Wikipedia article title, the
 * article's Wikidata item is within 2 km of the mapped point and is not a
 * settlement, and the article is categorised as a climbing area or as a
 * climbable landform.
 *
 * The full pass checks every mapped record once. The scheduled weekly pass
 * checks the current verified set plus the next batch of catalogue keys, so
 * coverage grows without pretending 50,000 records were reviewed in one run.
 *
 * Outputs:
 *   data/climbing-verification.json          the verified key snapshot
 *   data/climbing-verification-report.json   counts, samples and the cursor
 *
 * Usage:
 *   node scripts/sync-climbing-verification.mjs --all
 *   node scripts/sync-climbing-verification.mjs --limit=1500
 *   node scripts/sync-climbing-verification.mjs --offline   # caches only
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  buildRecordedIndex,
} from "./lib/climbing-activity.mjs";
import {
  cleanSpotName,
  isMappedCoordinate,
  SETTLEMENT_TYPES,
  verificationFor,
  VERIFICATION_REASON_LABELS,
} from "./lib/climbing-verification.mjs";
import {
  api,
  chunk,
  ENWIKI_API,
  resolveEntities,
  resolveTitles,
  sleep,
} from "./lib/photo-source.mjs";

const DATA_DIR = "data/climbing-spots";
const SNAPSHOT = "data/climbing-verification.json";
const REPORT = "data/climbing-verification-report.json";
const CACHE_DIR = "artifacts";
const TITLE_CACHE = path.join(CACHE_DIR, "climbing-verification-title-cache.json");
const ENTITY_CACHE = path.join(CACHE_DIR, "climbing-verification-entity-cache.json");
const CATEGORY_CACHE = path.join(CACHE_DIR, "climbing-verification-category-cache.json");
const PHOTO_TITLE_CACHE = path.join(CACHE_DIR, "climbing-title-cache.json");
const DEFAULT_BATCH = 1_500;
const MIN_EXPECTED_VERIFIED = 300;
const MAX_DISTANCE_KM = 2;
const CACHE_SAVE_EVERY = 20;

const args = new Set(process.argv.slice(2));
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const batchSize = limitArg ? Number(limitArg.slice("--limit=".length)) : DEFAULT_BATCH;
const scanAll = args.has("--all");
const offline = args.has("--offline");

if (!scanAll && (!Number.isInteger(batchSize) || batchSize < 1)) {
  throw new Error("--limit must be a positive integer.");
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function keyOrder(left, right) {
  const leftNumeric = /^\d+$/.test(left);
  const rightNumeric = /^\d+$/.test(right);
  if (leftNumeric && rightNumeric) return Number(left) - Number(right);
  if (leftNumeric) return -1;
  if (rightNumeric) return 1;
  return left.localeCompare(right);
}

async function loadRows() {
  const rows = [];
  const files = (await readdir(DATA_DIR))
    .filter((file) => file.endsWith(".json"))
    .sort();
  for (const file of files) {
    const shard = JSON.parse(await readFile(path.join(DATA_DIR, file), "utf8"));
    for (const row of shard) {
      /* Keep the audit fields so the snapshot can report the same published,
         recorded and source-only totals the app uses. Identity evidence only
         needs the first ten fields. */
      rows.push(row);
    }
  }
  return rows;
}

function loadSnapshot() {
  return readJson(SNAPSHOT, {
    generatedAt: null,
    records: {},
    nextKey: null,
  });
}

/** The photo sync already resolved these exact titles; reuse them. */
async function loadTitleCache() {
  const cache = await readJson(TITLE_CACHE, {});
  const photoCache = await readJson(PHOTO_TITLE_CACHE, {});
  for (const [name, hit] of Object.entries(photoCache)) {
    if (!(name in cache)) cache[name] = hit;
  }
  return cache;
}

/** Wikipedia categories, following the API's continuation pages. */
async function resolveCategories(titles) {
  const categories = new Map();
  const batches = chunk([...new Set(titles)], 50);
  for (const [index, batch] of batches.entries()) {
    let continuation = null;
    do {
      const params = {
        action: "query",
        prop: "categories",
        titles: batch.join("|"),
        redirects: "1",
        formatversion: "2",
        cllimit: "max",
        clshow: "!hidden",
        ...continuation,
      };
      const data = await api(ENWIKI_API, params);
      for (const page of data.query?.pages ?? []) {
        if (!page?.title || page.missing || page.invalid) continue;
        const found = categories.get(page.title) ?? [];
        for (const category of page.categories ?? []) {
          if (!found.includes(category.title)) found.push(category.title);
        }
        categories.set(page.title, found);
      }
      continuation = data.continue ?? null;
      if (continuation) await sleep(150);
    } while (continuation);
    if (index < batches.length - 1) await sleep(150);
  }
  return categories;
}

function sample(list, size = 12) {
  return list.slice(0, size);
}

async function main() {
  const rows = await loadRows();
  const recorded = buildRecordedIndex(rows);
  const spotByKey = new Map();
  for (const row of rows) {
    const key = row[1];
    if (typeof key !== "string" || !key) continue;
    spotByKey.set(key, {
      key,
      name: cleanSpotName(row[0] ?? ""),
      country: row[2] ?? "Unknown",
      lat: row[4],
      lon: row[5],
      recorded: recorded.hasRecorded(key),
    });
  }

  const mapped = [...spotByKey.values()]
    .filter((spot) => spot.name && isMappedCoordinate(spot.lat, spot.lon))
    .sort((left, right) => keyOrder(left.key, right.key));
  const mappedKeys = mapped.map((spot) => spot.key);

  const previous = await loadSnapshot();
  const previousRecords = previous.records ?? {};
  const recheck = Object.keys(previousRecords)
    .filter((key) => spotByKey.has(key))
    .sort(keyOrder);

  let batch = mapped;
  let nextKey = null;
  if (!scanAll) {
    const cursor = typeof previous.nextKey === "string" ? previous.nextKey : null;
    const start = cursor
      ? mapped.findIndex((spot) => keyOrder(spot.key, cursor) > 0)
      : 0;
    const from = start === -1 ? 0 : start;
    const selected = [];
    for (let index = 0; index < batchSize && mapped.length; index += 1) {
      selected.push(mapped[(from + index) % mapped.length]);
    }
    batch = selected;
    nextKey = selected.length ? selected[selected.length - 1].key : null;
  }

  const scannedKeys = [...new Set([...recheck, ...batch.map((spot) => spot.key)])];
  const scanned = scannedKeys
    .map((key) => spotByKey.get(key))
    .filter(Boolean);
  const names = [...new Set(scanned.map((spot) => spot.name))].filter(Boolean);
  console.log(
    `${scanAll ? "Full" : "Weekly"} verification: ${scanned.length} records, ` +
      `${names.length} names; ${recheck.length} current verified records rechecked.`,
  );

  const titleCache = await loadTitleCache();
  const entityCache = await readJson(ENTITY_CACHE, {});
  const categoryCache = await readJson(CATEGORY_CACHE, {});

  const missingTitles = names.filter((name) => !(name in titleCache));
  if (missingTitles.length && offline) {
    throw new Error(
      `${missingTitles.length} names are missing from the title cache (offline mode).`,
    );
  }
  let titleBatches = 0;
  for (const [index, group] of chunk(missingTitles, 50).entries()) {
    const found = await resolveTitles(group);
    for (const name of group) titleCache[name] = found.get(name) ?? null;
    titleBatches += 1;
    if ((index + 1) % CACHE_SAVE_EVERY === 0) {
      await writeJson(TITLE_CACHE, titleCache);
      console.log(`  cached ${index * 50 + group.length} new titles…`);
    }
    await sleep(150);
  }
  if (titleBatches) await writeJson(TITLE_CACHE, titleCache);

  const qids = [
    ...new Set(
      scanned
        .map((spot) => titleCache[spot.name]?.qid)
        .filter((qid) => typeof qid === "string"),
    ),
  ];
  const missingQids = qids.filter((qid) => !(qid in entityCache));
  if (missingQids.length && offline) {
    throw new Error(
      `${missingQids.length} items are missing from the entity cache (offline mode).`,
    );
  }
  let entityBatches = 0;
  for (const [index, group] of chunk(missingQids, 50).entries()) {
    const found = await resolveEntities(group);
    for (const [qid, entity] of found) entityCache[qid] = entity;
    entityBatches += 1;
    if ((index + 1) % CACHE_SAVE_EVERY === 0) {
      await writeJson(ENTITY_CACHE, entityCache);
      console.log(`  cached ${index * 50 + group.length} new items…`);
    }
    await sleep(150);
  }
  if (entityBatches) await writeJson(ENTITY_CACHE, entityCache);

  const identity = [];
  for (const spot of scanned) {
    const hit = titleCache[spot.name];
    if (!hit?.qid) continue;
    const entity = entityCache[hit.qid];
    if (!entity) continue;
    if (typeof entity.lat !== "number" || typeof entity.lon !== "number") continue;
    /* Filter before the category lookup so we do not fetch categories for a
       same-named town or a far-away article. */
    const distanceProbe = verificationFor({
      spot,
      hit,
      entity,
      categories: ["Category:Climbing areas"],
    });
    if (!distanceProbe) continue;
    identity.push({ spot, hit, entity });
  }

  const articles = [...new Set(identity.map((entry) => entry.hit.article))].filter(
    Boolean,
  );
  const missingArticles = articles.filter(
    (article) => !(article in categoryCache),
  );
  if (missingArticles.length && offline) {
    throw new Error(
      `${missingArticles.length} articles are missing from the category cache (offline mode).`,
    );
  }
  if (missingArticles.length) {
    console.log(`  fetching categories for ${missingArticles.length} articles…`);
    const found = await resolveCategories(missingArticles);
    for (const [article, categories] of found) {
      categoryCache[article] = categories;
    }
    await writeJson(CATEGORY_CACHE, categoryCache);
  }

  const current = { ...previousRecords };
  const next = {};
  const dropped = [];
  for (const entry of identity) {
    const result = verificationFor({
      spot: entry.spot,
      hit: entry.hit,
      entity: entry.entity,
      categories: categoryCache[entry.hit.article] ?? [],
    });
    if (!result?.ok) continue;
    next[entry.spot.key] = {
      qid: entry.hit.qid,
      article: entry.hit.article,
      distanceKm: result.distanceKm,
      category: result.category,
      reason: result.reason,
    };
  }

  for (const key of scannedKeys) {
    if (current[key] && !next[key]) {
      dropped.push({ key, name: spotByKey.get(key)?.name ?? "" });
    }
    delete current[key];
  }
  Object.assign(current, next);

  /* Prune records for keys that left the source catalogue or lost a mapped
     coordinate. A verified record must always resolve to a published row. */
  for (const key of Object.keys(current)) {
    const spot = spotByKey.get(key);
    if (!spot || !isMappedCoordinate(spot.lat, spot.lon)) {
      delete current[key];
    }
  }

  const records = Object.fromEntries(
    Object.entries(current).sort(([left], [right]) => keyOrder(left, right)),
  );
  const byReason = {};
  const byCountry = {};
  for (const [key, record] of Object.entries(records)) {
    byReason[record.reason] = (byReason[record.reason] ?? 0) + 1;
    const country = spotByKey.get(key)?.country ?? "Unknown";
    byCountry[country] = (byCountry[country] ?? 0) + 1;
  }
  const checkedAt = new Date().toISOString().slice(0, 10);
  const newVerified = Object.keys(records).filter((key) => !previousRecords[key]);
  const rowByKey = new Map(rows.map((row) => [row[1], row]));
  const publishedRows = rows.filter((row) => row[10] !== 0);
  const verifiedContainers = Object.keys(records).filter(
    (key) =>
      rowByKey.get(key)?.[10] !== 0 && rowByKey.get(key)?.[12] === 0,
  ).length;
  const codeOneContainers = rows.filter(
    (row) => row[10] === 1 && row[12] === 0,
  ).length;
  const counts = {
    spots: spotByKey.size,
    published: publishedRows.length,
    mapped: mappedKeys.length,
    scannedKeys: scanned.length,
    checkedNames: names.length,
    titleHits: scanned.filter((spot) => titleCache[spot.name]?.qid).length,
    identityCandidates: identity.length,
    verified: Object.keys(records).length,
    recorded: publishedRows.filter((row) => row[12] === 1).length,
    activityContainers: verifiedContainers + codeOneContainers,
    sourceOnly: publishedRows.filter((row) => row[10] === 3).length,
    blocked: rows.filter((row) => row[10] === 0).length,
    checkedThisRun: scanned.length,
    newVerified: newVerified.length,
    droppedVerified: dropped.length,
    byReason,
    byCountry,
  };

  /* A transient Wikimedia failure must not replace 628 verified records with
     an empty or collapsed set. The daily sync has the same 300-record floor. */
  const previousVerified = Object.keys(previousRecords).length;
  if (
    previousVerified >= MIN_EXPECTED_VERIFIED &&
    counts.verified < MIN_EXPECTED_VERIFIED
  ) {
    throw new Error(
      `Verified set would fall from ${previousVerified} to ${counts.verified}; ` +
        `refusing to write below ${MIN_EXPECTED_VERIFIED}. The previous snapshot is unchanged.`,
    );
  }

  await writeJson(SNAPSHOT, {
    generatedAt: checkedAt,
    checkedAt,
    source: "English Wikipedia and Wikidata",
    sourceUrl: "https://en.wikipedia.org/",
    license: "Wikipedia CC BY-SA 4.0; Wikidata CC0 1.0",
    resolution: {
      method:
        "exact English Wikipedia title, Wikidata coordinate within 2 km, " +
        "non-settlement item, and a climbing-area or climbable-landform category",
      maxDistanceKm: MAX_DISTANCE_KM,
      rules: {
        exactTitle: true,
        coordinateCheck: "Wikidata P625 within 2 km of the mapped OpenBeta point",
        excludedItemTypes: [...SETTLEMENT_TYPES],
        acceptedCategories: [
          "climbing, crag, bouldering or mountaineering",
          "rock formation, cliff, mountain, massif, summit, valley, gorge, canyon, peak, landform, ridge, escarpment, headland, quarry, volcanic plug, butte, mesa, spire, dome, tor, boulder or crag",
        ],
        recordedClimbsNote:
          "Recorded-climb evidence is a separate catalogue label. Verification says an independent source identifies the place, not that a climb is recorded or open.",
      },
      limits:
        "This is identity evidence, not access, route, condition or safety verification. A category and coordinate can be wrong; the checked date is shown.",
    },
    nextKey: scanAll ? null : nextKey,
    counts,
    records,
  });

  await writeJson(REPORT, {
    generatedAt: checkedAt,
    source: "English Wikipedia and Wikidata",
    method:
      "A verified record has a mapped point, an exact English Wikipedia title, a Wikidata item within 2 km that is not a settlement, and a climbing-area or climbable-landform category.",
    counts,
    reasonLabels: VERIFICATION_REASON_LABELS,
    coverage: {
      checkedThisRun: scanned.length,
      remainingMapped: Math.max(0, mappedKeys.length - scanned.length),
      scanMode: scanAll ? "full" : "bounded",
      nextKey: scanAll ? null : nextKey,
    },
    samples: {
      verified: sample(
        Object.entries(records).map(([key, record]) => ({
          key,
          name: spotByKey.get(key)?.name ?? "",
          country: spotByKey.get(key)?.country ?? "Unknown",
          ...record,
        })),
      ),
      dropped,
    },
    checks: [
      "Every verified key exists in the climbing shards and has a mapped coordinate.",
      "No verified record is a settlement or administrative item.",
      "No verified record is more than 2 km from its article's Wikidata point.",
      "A landform category is independent identity evidence; it does not require a recorded climb.",
    ],
  });

  console.log(
    `Verified: ${counts.verified} of ${mappedKeys.length} mapped records ` +
      `(${newVerified.length} new, ${dropped.length} dropped).`,
  );
  console.log(`Next cursor: ${scanAll ? "full scan complete" : nextKey ?? "wrapped"}.`);
  console.log(`Wrote ${SNAPSHOT} and ${REPORT}.`);
}

main().catch((error) => {
  console.error(
    `Climbing verification failed before completing a pass; the previous snapshot is still in place. ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
  console.error(
    "If a Wikimedia lookup failed, re-run with --offline to use the cached titles, entities and categories.",
  );
  process.exitCode = 1;
});
