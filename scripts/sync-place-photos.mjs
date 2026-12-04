/**
 * Attach a sourced Wikimedia Commons photograph to place pages.
 *
 * The Places tabs carry an editorial photo each, but a summit page still opened
 * as a wall of facts. This pass gives every catalogue peak that a free source
 * actually illustrates a header photograph, with the author, licence and file
 * page the licence requires. Nothing is inferred from appearance: the image is
 * the one Wikidata records for that item (P18), or the Wikipedia article's
 * Wikidata item after a coordinate check.
 *
 * Resolution order, strictest first:
 *   1. the peak's own Wikidata item (the world summit layer stores it);
 *   2. the English Wikipedia article named by a publisher list's source URL;
 *   3. an exact Wikipedia article title match, accepted only when the item's
 *      coordinate is within 25 km of the peak and its elevation within 400 m.
 *
 * A peak with no image or no verifiable match is left without a photo rather
 * than given a nearby or generic one.
 *
 * Usage:
 *   node scripts/sync-place-photos.mjs
 *   node scripts/sync-place-photos.mjs --limit 200
 *   node scripts/sync-place-photos.mjs --from-cache
 *
 * Images stay on upload.wikimedia.org and are served as 1280 px thumbnails. The
 * repository does not mirror them: the credit links the Commons file page, so
 * the licence stays visible wherever the image appears.
 *
 * The generated modules are sharded into 32 stable hash buckets. A summit page
 * loads one bucket of roughly fifteen kilobytes instead of the whole
 * four-thousand-row index. Alphabetical shards cannot do that: the catalogue is
 * dominated by names like "mount-…", which would leave one shard holding a
 * fifth of the records.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import process from "node:process";
import { createServer } from "vite";

const USER_AGENT =
  "TerranePhotoSync/1.0 (summit photo sync; https://github.com/NightwavesStudios/terrane)";
const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const ENWIKI_API = "https://en.wikipedia.org/w/api.php";

const MAX_DISTANCE_KM = 25;
const MAX_ELEVATION_DELTA_M = 400;
const THUMB_WIDTH = 1280;
const SHARD_COUNT = 32;
const BATCH = 50;
const DELAY_MS = 150;

const DATA_FILE = "data/place-photos.json";
const MODULE_DIR = "src/data/placePhotos";
const LEGACY_MODULE_FILE = "src/data/placePhotos.ts";

const hasFlag = (name) => process.argv.includes(name);
const argument = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function chunk(list, size) {
  const out = [];
  for (let index = 0; index < list.length; index += size) {
    out.push(list.slice(index, index + size));
  }
  return out;
}

/** Wikimedia APIs answer 429 and 5xx under load; back off rather than fail. */
async function api(endpoint, params, attempt = 0) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({ format: "json", ...params }).toString();
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    if (attempt >= 4) throw error;
    const wait = 1_500 * 2 ** attempt;
    console.warn(`  ${error.message}; retrying in ${wait} ms`);
    await sleep(wait);
    return api(endpoint, params, attempt + 1);
  }
}

function decodeEntities(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Commons metadata is HTML; the credit line prints plain text. */
function plainText(value) {
  if (typeof value !== "string") return "";
  return decodeEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\s+\)/g, ")")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Commons answers with upload.wikimedia.org or thumb.wikimedia.org depending on
 * the file. Both serve the same object; the canonical host is the first.
 */
function canonicalThumbUrl(value) {
  try {
    const url = new URL(value.split("?")[0]);
    return `https://upload.wikimedia.org${url.pathname}`;
  } catch {
    return value.split("?")[0];
  }
}

function haversineKm(a, b) {
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function qidFromSourceUrl(url) {
  const match = /wikidata\.org\/wiki\/(Q\d+)/.exec(url ?? "");
  return match ? match[1] : null;
}

function wikipediaTitle(url) {
  const match = /en\.wikipedia\.org\/wiki\/([^#?]+)/.exec(url ?? "");
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).replace(/_/g, " ");
  } catch {
    return null;
  }
}

async function loadPeaks() {
  const server = await createServer({
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "silent",
  });
  try {
    const catalogue = await server.ssrLoadModule("/src/data/catalogue.ts");
    return catalogue.PEAKS;
  } finally {
    await server.close();
  }
}

/** English Wikipedia title -> Wikidata item, in batches of fifty. */
async function resolveTitles(titles) {
  const resolved = new Map();
  const batches = chunk([...new Set(titles)], BATCH);
  for (const [index, batch] of batches.entries()) {
    const data = await api(ENWIKI_API, {
      action: "query",
      prop: "pageprops",
      titles: batch.join("|"),
      redirects: "1",
      formatversion: "2",
    });
    const normalized = new Map();
    for (const item of data.query?.normalized ?? []) {
      normalized.set(item.from, item.to);
    }
    const redirects = new Map();
    for (const item of data.query?.redirects ?? []) {
      redirects.set(item.from, item.to);
    }
    const byTitle = new Map();
    for (const page of data.query?.pages ?? []) {
      if (page.missing || page.invalid) continue;
      byTitle.set(page.title, page);
    }
    for (const title of batch) {
      const step1 = normalized.get(title) ?? title;
      const step2 = redirects.get(step1) ?? step1;
      const page = byTitle.get(step2) ?? byTitle.get(step1) ?? byTitle.get(title);
      const qid = page?.pageprops?.wikibase_item;
      if (qid) resolved.set(title, { qid, article: page.title });
    }
    if (index < batches.length - 1) await sleep(DELAY_MS);
  }
  return resolved;
}

function claimValues(entity, property) {
  const claims = entity?.claims?.[property];
  if (!Array.isArray(claims)) return [];
  const rank = { preferred: 0, normal: 1, deprecated: 2 };
  return [...claims]
    .filter((claim) => claim?.mainsnak?.datavalue)
    .sort((left, right) => (rank[left.rank] ?? 1) - (rank[right.rank] ?? 1))
    .map((claim) => claim.mainsnak.datavalue.value);
}

function claimAmount(entity, property) {
  const value = claimValues(entity, property)[0];
  if (!value || typeof value !== "object") return null;
  const amount = Number(value.amount);
  if (!Number.isFinite(amount)) return null;
  return value.unit?.endsWith("Q3710") ? amount * 0.3048 : amount;
}

/** P18 image file names, P625 coordinate and P2044 elevation per item. */
async function resolveEntities(qids) {
  const entities = new Map();
  const batches = chunk([...new Set(qids)], BATCH);
  for (const [index, batch] of batches.entries()) {
    const data = await api(WIKIDATA_API, {
      action: "wbgetentities",
      ids: batch.join("|"),
      props: "claims",
      formatversion: "2",
    });
    for (const [qid, entity] of Object.entries(data.entities ?? {})) {
      if (!entity || entity.missing) continue;
      const images = claimValues(entity, "P18").filter(
        (value) => typeof value === "string",
      );
      const coordinate = claimValues(entity, "P625")[0];
      entities.set(qid, {
        images,
        lat: typeof coordinate?.latitude === "number" ? coordinate.latitude : null,
        lon: typeof coordinate?.longitude === "number" ? coordinate.longitude : null,
        elevationM: claimAmount(entity, "P2044"),
      });
    }
    if (index < batches.length - 1) await sleep(DELAY_MS);
  }
  return entities;
}

/** Commons file metadata for up to fifty titles per request. */
async function resolveImages(fileNames) {
  const images = new Map();
  const batches = chunk([...new Set(fileNames)], BATCH);
  for (const [index, batch] of batches.entries()) {
    const data = await api(COMMONS_API, {
      action: "query",
      prop: "imageinfo",
      titles: batch.map((name) => `File:${name}`).join("|"),
      iiprop: "url|size|extmetadata",
      iiurlwidth: String(THUMB_WIDTH),
      formatversion: "2",
    });
    const normalized = new Map();
    for (const item of data.query?.normalized ?? []) {
      normalized.set(item.from, item.to);
    }
    const redirects = new Map();
    for (const item of data.query?.redirects ?? []) {
      redirects.set(item.from, item.to);
    }
    const byTitle = new Map();
    for (const page of data.query?.pages ?? []) {
      if (page.missing || page.invalid || !page.imageinfo?.[0]) continue;
      byTitle.set(page.title, page);
    }
    for (const name of batch) {
      const key = `File:${name}`;
      const step1 = normalized.get(key) ?? key;
      const step2 = redirects.get(step1) ?? step1;
      const page = byTitle.get(step2) ?? byTitle.get(step1) ?? byTitle.get(key);
      const info = page?.imageinfo?.[0];
      if (!info) continue;
      const meta = info.extmetadata ?? {};
      images.set(name, {
        title: page.title.replace(/^File:/, ""),
        thumbnailUrl: canonicalThumbUrl(info.thumburl ?? info.url),
        width: info.thumbwidth ?? info.width,
        height: info.thumbheight ?? info.height,
        credit: plainText(meta.Artist?.value) || "Unknown author",
        licence: plainText(meta.LicenseShortName?.value) || "See file page",
        licenceUrl:
          typeof meta.LicenseUrl?.value === "string" ? meta.LicenseUrl.value : "",
        description: plainText(meta.ImageDescription?.value),
        filePage: info.descriptionurl ?? "",
      });
    }
    if (index < batches.length - 1) await sleep(DELAY_MS);
  }
  return images;
}

/** Commons descriptions are often camera settings; keep only photo prose. */
function altFrom(description, fallback) {
  const text = (description ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 12 || text.length > 180) return fallback;
  if (/^(own work|self-photographed|photo by|taken (by|with)|camera|exif)/i.test(text)) {
    return fallback;
  }
  return text;
}

function captionFor(peak) {
  const place = peak.range || peak.location || "";
  return place ? `${peak.name}, ${place}` : peak.name;
}

/**
 * A stable bucket per slug, so a record keeps its shard as the catalogue grows.
 * FNV-1a spreads the "mount-…" names that an alphabetical split would pile into
 * one module; the loader in the generated index repeats this rule.
 */
function shardKey(slug) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < slug.length; index += 1) {
    hash ^= slug.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return String((hash >>> 0) % SHARD_COUNT).padStart(2, "0");
}

function licenceTable(photos) {
  const licences = [...new Set(photos.map((photo) => photo.licence))]
    .sort((left, right) => left.localeCompare(right))
    .map((name) => {
      const photo = photos.find((entry) => entry.licence === name);
      return { name, url: photo.licenceUrl };
    });
  return licences;
}

/**
 * One module per initial, so a summit page fetches only its own slice. The
 * shared licence table keeps each row to its index in that list.
 */
async function writeModules(photos, candidateCount, licences) {
  const filePage = "https://commons.wikimedia.org/wiki/File:";

  await rm(LEGACY_MODULE_FILE, { force: true });
  await rm(`${MODULE_DIR}/shards`, { recursive: true, force: true });
  await mkdir(`${MODULE_DIR}/shards`, { recursive: true });

  await writeFile(
    `${MODULE_DIR}/licences.ts`,
    `/** Generated by scripts/sync-place-photos.mjs. Licence name and URL. */\nconst LICENCES: readonly (readonly [string, string])[] = [\n${licences
      .map((entry) => `  [${JSON.stringify(entry.name)}, ${JSON.stringify(entry.url)}],`)
      .join("\n")}\n];\n\nexport default LICENCES;\n`,
    "utf8",
  );

  const byShard = new Map();
  for (const photo of photos) {
    const key = shardKey(photo.slug);
    if (!byShard.has(key)) byShard.set(key, []);
    byShard.get(key).push(photo);
  }

  for (const [key, shardPhotos] of [...byShard].sort()) {
    const entries = shardPhotos
      .map((photo) => {
        const index = licences.findIndex((entry) => entry.name === photo.licence);
        const record = {
          src: canonicalThumbUrl(photo.thumbnailUrl),
          width: photo.width,
          height: photo.height,
          alt: photo.alt,
          caption: photo.caption,
          credit: photo.credit,
          licence: licences[index]?.[0] ?? photo.licence,
          licenceUrl: licences[index]?.[1] ?? photo.licenceUrl,
          filePage: photo.filePage || filePage + photo.title.replace(/ /g, "_"),
        };
        return `  ${JSON.stringify(photo.slug)}: ${JSON.stringify(record)},`;
      })
      .join("\n");
    await writeFile(
      `${MODULE_DIR}/shards/${key}.ts`,
      `import type { SourcePhoto } from "../../../types/photos";\n\n/** Generated by scripts/sync-place-photos.mjs. ${shardPhotos.length} photographs. */\nconst SHARD: Record<string, SourcePhoto> = {\n${entries}\n};\n\nexport default SHARD;\n`,
      "utf8",
    );
  }

  await writeFile(
    `${MODULE_DIR}/index.ts`,
    `import type { SourcePhoto } from "../../types/photos";

/**
 * Generated by scripts/sync-place-photos.mjs on ${new Date().toISOString().slice(0, 10)}.
 * Do not edit by hand: run \`npm run sync:photos\`.
 *
 * Source: Wikimedia Commons. ${photos.length.toLocaleString("en-US")} of
 * ${candidateCount.toLocaleString("en-US")} catalogue peaks carry a photograph the
 * source records for that summit, with the author and licence Commons reports.
 * Images are served from upload.wikimedia.org as ${THUMB_WIDTH} px thumbnails;
 * each credit links the file page, where the licence lives. Records are spread
 * over ${SHARD_COUNT} stable hash buckets, so a page loads one small module.
 *
 * A peak is absent here when the source has no image for it or when a
 * same-named article could not be confirmed by coordinate and elevation. No
 * nearby or generic photograph stands in.
 */
export const PLACE_PHOTOS_META = {
  checkedAt: "${new Date().toISOString().slice(0, 10)}",
  source: "Wikimedia Commons",
  sourceUrl: "https://commons.wikimedia.org/",
  count: ${photos.length},
  thumbnailWidth: ${THUMB_WIDTH},
  bucketCount: ${SHARD_COUNT},
} as const;

const SHARDS = import.meta.glob("./shards/*.ts") as Record<
  string,
  () => Promise<{ default: Record<string, SourcePhoto> }>
>;

/** Which bucket holds this slug; the sync script repeats this rule. */
export function placePhotoBucket(slug: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < slug.length; index += 1) {
    hash ^= slug.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return String((hash >>> 0) % PLACE_PHOTOS_META.bucketCount).padStart(2, "0");
}

/** The shard for this slug, loaded on demand and cached by the bundler. */
export async function placePhotoFor(
  slug: string,
): Promise<SourcePhoto | null> {
  const load = SHARDS[\`./shards/\${placePhotoBucket(slug)}.ts\`];
  if (!load) return null;
  const shard = await load();
  return shard.default[slug] ?? null;
}
`,
    "utf8",
  );
}

/** Rebuild the modules from the saved snapshot without touching the network. */
async function fromCache() {
  const raw = JSON.parse(await readFile(DATA_FILE, "utf8"));
  const photos = (raw.records ?? []).map((photo) => ({
    ...photo,
    thumbnailUrl: canonicalThumbUrl(photo.thumbnailUrl),
    alt: (photo.alt ?? "").replace(/\s+\)/g, ")"),
  }));
  const candidateCount = raw.counts?.candidatePeaks ?? photos.length;
  // The first network run could keep a thumbnail host that is not canonical;
  // rewriting the snapshot keeps the provenance file usable on its own.
  await writeFile(
    DATA_FILE,
    `${JSON.stringify({ ...raw, records: photos }, null, 2)}\n`,
    "utf8",
  );
  await writeModules(photos, candidateCount, licenceTable(photos));
  console.log(`Rebuilt ${MODULE_DIR} from cache: ${photos.length} photographs.`);
}

async function main() {
  if (hasFlag("--from-cache")) {
    await fromCache();
    return;
  }

  const limit = Number(argument("--limit")) || Infinity;
  const allPeaks = await loadPeaks();
  const peaks = allPeaks.slice(0, limit);
  console.log(`Resolving photographs for ${peaks.length} catalogue peaks…`);

  /** slug -> {qid, matchedBy} */
  const candidates = new Map();
  for (const peak of peaks) {
    const qid = qidFromSourceUrl(peak.sourceUrl);
    if (qid) {
      candidates.set(peak.slug, { qid, matchedBy: "wikidata" });
      continue;
    }
    const title = wikipediaTitle(peak.sourceUrl);
    if (title) candidates.set(peak.slug, { title, matchedBy: "article" });
  }

  const articlePeaks = peaks.filter(
    (peak) => !candidates.has(peak.slug) && peak.name,
  );
  if (articlePeaks.length) {
    const byTitle = await resolveTitles(articlePeaks.map((peak) => peak.name));
    let matched = 0;
    for (const peak of articlePeaks) {
      const hit = byTitle.get(peak.name);
      if (!hit) continue;
      candidates.set(peak.slug, {
        qid: hit.qid,
        matchedBy: "name",
        articleTitle: hit.article,
      });
      matched += 1;
    }
    console.log(`Name matches: ${matched} of ${articlePeaks.length}.`);
  }

  const articleTitles = [...candidates.values()]
    .filter((candidate) => candidate.title)
    .map((candidate) => candidate.title);
  if (articleTitles.length) {
    const byTitle = await resolveTitles(articleTitles);
    for (const candidate of candidates.values()) {
      if (!candidate.title) continue;
      const hit = byTitle.get(candidate.title);
      if (!hit) continue;
      candidate.qid = hit.qid;
      candidate.articleTitle = hit.article;
    }
  }

  const qids = [...candidates.values()]
    .map((candidate) => candidate.qid)
    .filter(Boolean);
  console.log(`${qids.length} peaks resolve to a Wikidata item.`);
  const entities = await resolveEntities(qids);

  /** Distance and elevation checks keep a same-named item from standing in. */
  const rejected = { noItem: 0, noImage: 0, coordinate: 0, elevation: 0, image: 0 };
  const chosen = [];
  for (const peak of peaks) {
    const candidate = candidates.get(peak.slug);
    if (!candidate?.qid) {
      rejected.noItem += 1;
      continue;
    }
    const entity = entities.get(candidate.qid);
    if (!entity) {
      rejected.noItem += 1;
      continue;
    }
    if (candidate.matchedBy === "name") {
      if (
        typeof peak.lat !== "number" ||
        typeof entity.lat !== "number" ||
        typeof entity.lon !== "number"
      ) {
        rejected.coordinate += 1;
        continue;
      }
      const distance = haversineKm(
        { lat: peak.lat, lon: peak.lon },
        { lat: entity.lat, lon: entity.lon },
      );
      if (distance > MAX_DISTANCE_KM) {
        rejected.coordinate += 1;
        continue;
      }
      if (
        typeof peak.elevationM === "number" &&
        typeof entity.elevationM === "number" &&
        Math.abs(peak.elevationM - entity.elevationM) > MAX_ELEVATION_DELTA_M
      ) {
        rejected.elevation += 1;
        continue;
      }
    }
    if (!entity.images.length) {
      rejected.noImage += 1;
      continue;
    }
    chosen.push({ peak, entity, candidate });
  }

  const imageNames = chosen.flatMap((entry) => entry.entity.images.slice(0, 3));
  console.log(`Fetching ${new Set(imageNames).size} Commons files…`);
  const images = await resolveImages(imageNames);

  const photos = [];
  for (const { peak, entity } of chosen) {
    const image = entity.images
      .map((name) => images.get(name))
      .find((value) => value && value.width && value.height);
    if (!image) {
      rejected.image += 1;
      continue;
    }
    const caption = captionFor(peak);
    photos.push({
      slug: peak.slug,
      name: peak.name,
      qid: qidFromSourceUrl(peak.sourceUrl) ?? "",
      title: image.title,
      thumbnailUrl: image.thumbnailUrl,
      width: image.width,
      height: image.height,
      caption,
      alt: altFrom(image.description, caption),
      credit: image.credit,
      licence: image.licence,
      licenceUrl: image.licenceUrl,
      filePage: image.filePage,
    });
  }

  photos.sort((left, right) => left.slug.localeCompare(right.slug));
  const licences = licenceTable(photos);

  await writeFile(
    DATA_FILE,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString().slice(0, 10),
        source: "Wikimedia Commons",
        endpoint: COMMONS_API,
        resolution: {
          directWikidata: [...candidates.values()].filter(
            (candidate) => candidate.matchedBy === "wikidata" && candidate.qid,
          ).length,
          articleUrl: [...candidates.values()].filter(
            (candidate) => candidate.matchedBy === "article" && candidate.qid,
          ).length,
          nameMatch: [...candidates.values()].filter(
            (candidate) => candidate.matchedBy === "name" && candidate.qid,
          ).length,
          maxDistanceKm: MAX_DISTANCE_KM,
          maxElevationDeltaM: MAX_ELEVATION_DELTA_M,
        },
        counts: { candidatePeaks: peaks.length, withPhoto: photos.length, rejected },
        licences,
        records: photos,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  await writeModules(photos, peaks.length, licences);

  console.log(`Photos: ${photos.length} of ${peaks.length} peaks.`);
  console.log(`Rejected: ${JSON.stringify(rejected)}`);
  console.log(`Wrote ${MODULE_DIR} and ${DATA_FILE}.`);
  console.log("Licences:", licences.map((entry) => entry.name).join(", "));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
