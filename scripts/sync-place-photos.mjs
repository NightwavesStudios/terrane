/**
 * Attach a sourced Wikimedia Commons photograph to place pages.
 *
 * The Places tabs carry an editorial photo each, but a summit page still opened
 * as a wall of facts. This pass gives every catalogue peak that a free source
 * actually illustrates a header photograph, with the author, licence and file
 * page the licence requires. Nothing is inferred from appearance: the image is
 * the one Wikidata records for that item (P18), the article's own lead image
 * when the item has no P18, or the Wikipedia article's Wikidata item after a
 * coordinate check.
 *
 * Resolution order, strictest first:
 *   1. the peak's own Wikidata item (the world summit layer stores it);
 *   2. the English Wikipedia article named by a publisher list's source URL;
 *   3. an exact Wikipedia article title match, accepted only when the item's
 *      coordinate is within 25 km of the peak and its elevation within 400 m;
 *   4. the lead image of the same verified article, when its Wikidata item has
 *      no P18. The file is still checked against Commons, so a non-free local
 *      upload is skipped.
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
import {
  altFrom,
  canonicalThumbUrl,
  cleanCredit,
  COMMONS_API,
  haversineKm,
  licenceTable,
  resolveEntities,
  resolveImages,
  resolveLeadImages,
  resolveTitles,
  shardKey,
  THUMB_WIDTH,
} from "./lib/photo-source.mjs";

const MAX_DISTANCE_KM = 25;
const MAX_ELEVATION_DELTA_M = 400;
const SHARD_COUNT = 32;

const DATA_FILE = "data/place-photos.json";
const MODULE_DIR = "src/data/placePhotos";
const LEGACY_MODULE_FILE = "src/data/placePhotos.ts";

const hasFlag = (name) => process.argv.includes(name);
const argument = (name) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
};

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

function captionFor(peak) {
  const place = peak.range || peak.location || "";
  return place ? `${peak.name}, ${place}` : peak.name;
}

/** Words that describe any mountain and cannot confirm a file names this one. */
const GENERIC_NAME_TOKENS = new Set([
  "mount",
  "mountain",
  "mountains",
  "peak",
  "peaks",
  "massif",
  "range",
  "the",
  "and",
  "of",
  "de",
  "la",
  "le",
  "del",
  "di",
  "north",
  "south",
  "east",
  "west",
]);

function normalizeName(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * An article's lead image can be a range view, a map or a lake. For the
 * lead-image tier only, the file must name the summit in its title or Commons
 * description; a generic illustration is not a photograph of the peak.
 */
function fileNamesPeak(peak, image) {
  const tokens = normalizeName(peak.name)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !GENERIC_NAME_TOKENS.has(token));
  if (!tokens.length) return false;
  const haystack = normalizeName(`${image.title} ${image.description}`);
  return tokens.some((token) => haystack.includes(token));
}

function licenceEntry(licences, photo) {
  const index = licences.findIndex((entry) => entry.name === photo.licence);
  return {
    name: licences[index]?.[0] ?? photo.licence,
    url: licences[index]?.[1] ?? photo.licenceUrl,
  };
}

/**
 * One module per bucket, so a summit page fetches only its own slice. The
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
    const key = shardKey(photo.slug, SHARD_COUNT);
    if (!byShard.has(key)) byShard.set(key, []);
    byShard.get(key).push(photo);
  }

  for (const [key, shardPhotos] of [...byShard].sort()) {
    const entries = shardPhotos
      .map((photo) => {
        const licence = licenceEntry(licences, photo);
        const record = {
          src: canonicalThumbUrl(photo.thumbnailUrl),
          width: photo.width,
          height: photo.height,
          alt: photo.alt,
          caption: photo.caption,
          credit: photo.credit,
          licence: licence.name,
          licenceUrl: licence.url,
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
  const photos = (raw.records ?? [])
    /* Older snapshots could keep a PDF, map or video because imageinfo was
       not MIME-checked. Those are not page photographs: drop them on every
       cache rebuild instead of rendering a broken <img>. */
    .filter((photo) =>
      /\.(?:jpe?g|png|gif|webp|avif|tiff?)$/i.test(photo.title ?? "") &&
      !/\b(?:basemap|locator|diagram|logo|chart)\b/i.test(photo.title ?? ""),
    )
    .map((photo) => ({
      ...photo,
      thumbnailUrl: canonicalThumbUrl(photo.thumbnailUrl),
      alt: altFrom((photo.alt ?? "").replace(/\s+\)/g, ")"), photo.caption),
      // Credits in the first snapshot kept the raw Artist field; re-clean them
      // so a cache rebuild fixes the pages without a network pass.
      credit: cleanCredit(photo.credit),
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

  /* Tier 4: an item without P18 can still have an illustrated article. The
     article belongs to the item that already passed the identity check, so
     this adds a photograph without relaxing coordinate or elevation. */
  const leadByQid = new Map();
  for (const candidate of candidates.values()) {
    if (!candidate.qid) continue;
    const entity = entities.get(candidate.qid);
    if (!entity || entity.images.length) continue;
    const article = entity.article ?? candidate.articleTitle;
    if (article) leadByQid.set(candidate.qid, article);
  }
  const leadPhotoByQid = new Map();
  if (leadByQid.size) {
    const leadImages = await resolveLeadImages([...new Set(leadByQid.values())]);
    for (const [qid, article] of leadByQid) {
      const image = leadImages.get(article);
      if (!image) continue;
      leadPhotoByQid.set(qid, image);
      entities.get(qid).images = [image];
    }
    console.log(
      `Article lead images: ${leadPhotoByQid.size} for ${leadByQid.size} items without P18.`,
    );
  }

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

  let leadPhotos = 0;
  const photos = [];
  for (const { peak, entity, candidate } of chosen) {
    const viaLead = leadPhotoByQid.has(candidate.qid);
    const image = entity.images
      .map((name) => images.get(name))
      .find(
        (value) =>
          value &&
          value.width &&
          value.height &&
          (!viaLead || fileNamesPeak(peak, value)),
      );
    if (!image) {
      rejected.image += 1;
      continue;
    }
    if (viaLead) leadPhotos += 1;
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
      via: viaLead ? "article-lead-image" : "wikidata-p18",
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
          articleLeadImage: leadPhotos,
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
