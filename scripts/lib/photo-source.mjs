/**
 * Shared Wikimedia helpers for the photo syncs.
 *
 * The peak, cave and climbing syncs all read the same two sources: Wikidata
 * for the item's image claim and coordinates, and Wikimedia Commons for the
 * file's thumbnail, author and licence. Keeping one copy here means a credit
 * is cleaned and a thumbnail is canonicalised the same way everywhere.
 *
 * Nothing in this module decides that a photograph belongs to a place. Each
 * sync applies its own identity rule first, then calls the lookups here.
 */
export const USER_AGENT =
  "TerranePhotoSync/1.0 (place photo sync; https://github.com/NightwavesStudios/terrane)";
export const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
export const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
export const ENWIKI_API = "https://en.wikipedia.org/w/api.php";
export const THUMB_WIDTH = 1280;
export const BATCH = 50;
export const DELAY_MS = 150;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function chunk(list, size) {
  const out = [];
  for (let index = 0; index < list.length; index += size) {
    out.push(list.slice(index, index + size));
  }
  return out;
}

/** Wikimedia APIs answer 429 and 5xx under load; back off rather than fail. */
export async function api(endpoint, params, attempt = 0) {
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

export function decodeEntities(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Commons metadata is HTML; the credit line prints plain text. */
export function plainText(value) {
  if (typeof value !== "string") return "";
  return decodeEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\s+\)/g, ")")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The Artist field is free text, so credits arrive with MediaWiki furniture:
 * file names from an upload template, `( talk · contribs )` links, signature
 * timestamps, bare URLs and whole permission paragraphs. A credit line should
 * name the photographer and any derivative work, and nothing else.
 *
 * The cleanup is deliberately conservative: it drops navigation, file names
 * and contact details, but never a person. A field with no name left becomes
 * "Unknown author" rather than a guess; the credit still links the file page.
 * Running it twice changes nothing, so a cache rebuild can re-clean old rows.
 */
export function cleanCredit(value) {
  let text = plainText(value);
  if (!text) return "Unknown author";

  // Wikitext links: [[File:Foo.jpg|Foo]] and [https://example.com Author].
  text = text
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[(?:https?:\/\/|www\.)\S+\s+([^\]]+)\]/gi, "$1");

  // "Mount_Everest_as_seen_from_Drukair2.jpg : shrimpo1967" — the file name is
  // not part of the credit; the credit already links the file page.
  let previous;
  do {
    previous = text;
    text = text.replace(
      /^\s*[*\s]*[^:;*]{1,160}\.(?:jpe?g|png|gif|tiff?|svg)\s*:\s*/i,
      "",
    );
  } while (text !== previous);
  text = text.replace(/\b[\w-]+\.(?:jpe?g|png|gif|tiff?|svg)\b\s*:?\s*/gi, "");

  // Attribution templates: links to talk, contributions and uploads, plus the
  // ~~~~ signature the user left behind.
  text = text
    .replace(/\(\s*talk(?:\s*·\s*contribs)?\s*\)/gi, "")
    .replace(/\(\s*talk\s*·\s*contribs\s*\)/gi, "")
    .replace(/\(\s*uploads\s*\)/gi, "")
    .replace(/\b\d{1,2}:\d{2},\s*\d{1,2}\s+\w+\s+\d{4}\s*\(UTC\)/gi, "");

  // "This Photo was taken by X. Feel free to use..." — keep the name only.
  const taken =
    /^This (?:photo|picture|image) was taken by\s+(.+)$/i.exec(text) ??
    /^This file was provided .*?\s+by\s+(.+)$/i.exec(text);
  if (taken) {
    text = taken[1]
      .split(
        /\.\s+(?=Feel free|Please|If you|The author|This image|It may|You may|I would|Otherwise)/i,
      )[0]
      .split(/\s+(?=If you\b|Please\b|Feel free\b|The author\b)/i)[0]
      .replace(/\s*[.·]\s*$/, "");
  }

  // Upload history is not part of the credit. Keep the name when the clause
  // is the only thing there, drop it when it repeats an earlier author.
  text = text
    .replace(/\.\s+The original uploader was .*?Wikipedia\.?/gi, ".")
    .replace(/\.\s+The original uploader was [^.]+\.?/gi, ".")
    .replace(
      /\b(?:The )?[Oo]riginal uploader was\s+([^,.]+?)(?:\s+at\s+[\w.]+)?(?=\s|$|\.)/g,
      "$1",
    )
    .replace(/\s+[Tt]alk [Pp]age\b/g, "");

  // Long permission paragraphs are not part of the credit.
  text = text.split(
    /\.\s+(?=Feel free|Please|If you|The author|This image|This specifically|Otherwise|You may|It may|I would)\b/i,
  )[0];

  // A bare URL is not an author name; the file page already links the source.
  text = text
    .replace(/\(\s*(?:https?:\/\/|www\.)[^)]*\)/gi, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\bwww\.\S+/gi, "")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, "");

  // Underscores are MediaWiki's word separator, not part of a name.
  text = text.replace(/(?<=\w)_(?=\w)/g, " ");

  // "Etxaburu ( Etxaburu )" repeats the name once its links are gone.
  text = text.replace(/^(.{2,60}?)\s*\(\s*\1\s*\)$/i, "$1");

  text = text
    .replace(/\bderivative work\s*:\s*/gi, ", derivative work by ")
    .replace(/(, derivative work by ([^,]+))(?:, derivative work by \2)+/gi, "$1")
    .replace(/\s*\(\s*\)/g, "")
    .replace(/\s+([,.;])/g, "$1")
    .replace(/\.\s*,/g, ",")
    .replace(/,\s*,/g, ",")
    .replace(/^[\s.,;:*-]+|[\s.,;:*-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // A placeholder such as "_" names nobody; the file page still credits them.
  if (!/[A-Za-z0-9]/.test(text)) return "Unknown author";
  return text;
}

/**
 * Commons answers with upload.wikimedia.org or thumb.wikimedia.org depending on
 * the file. Both serve the same object; the canonical host is the first.
 */
export function canonicalThumbUrl(value) {
  try {
    const url = new URL(value.split("?")[0]);
    return `https://upload.wikimedia.org${url.pathname}`;
  } catch {
    return value.split("?")[0];
  }
}

export function haversineKm(a, b) {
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

export function claimValues(entity, property) {
  const claims = entity?.claims?.[property];
  if (!Array.isArray(claims)) return [];
  const rank = { preferred: 0, normal: 1, deprecated: 2 };
  return [...claims]
    .filter((claim) => claim?.mainsnak?.datavalue)
    .sort((left, right) => (rank[left.rank] ?? 1) - (rank[right.rank] ?? 1))
    .map((claim) => claim.mainsnak.datavalue.value);
}

export function claimAmount(entity, property) {
  const value = claimValues(entity, property)[0];
  if (!value || typeof value !== "object") return null;
  const amount = Number(value.amount);
  if (!Number.isFinite(amount)) return null;
  return value.unit?.endsWith("Q3710") ? amount * 0.3048 : amount;
}

/**
 * English Wikipedia title -> Wikidata item, in batches of fifty. Callers pass
 * the article their source names, so a hit is an identity, not a guess.
 */
export async function resolveTitles(titles, endpoint = ENWIKI_API) {
  const resolved = new Map();
  const batches = chunk([...new Set(titles)], BATCH);
  for (const [index, batch] of batches.entries()) {
    const data = await api(endpoint, {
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

/** P18 file names, P625 coordinate, P2044 elevation and P31 types per item. */
export async function resolveEntities(qids) {
  const entities = new Map();
  const batches = chunk([...new Set(qids)], BATCH);
  for (const [index, batch] of batches.entries()) {
    const data = await api(WIKIDATA_API, {
      action: "wbgetentities",
      ids: batch.join("|"),
      props: "claims|sitelinks",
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
        types: claimValues(entity, "P31")
          .map((value) => (typeof value === "object" ? value.id : null))
          .filter(Boolean),
        article: entity.sitelinks?.enwiki?.title ?? null,
      });
    }
    if (index < batches.length - 1) await sleep(DELAY_MS);
  }
  return entities;
}

/**
 * The lead image of an English Wikipedia article. Used only for an item the
 * peak sync has already verified, and only when the item has no P18. The file
 * is still checked against Commons, so a non-free local upload is skipped.
 */
export async function resolveLeadImages(titles) {
  const images = new Map();
  const batches = chunk([...new Set(titles)], BATCH);
  for (const [index, batch] of batches.entries()) {
    const data = await api(ENWIKI_API, {
      action: "query",
      prop: "pageimages",
      titles: batch.join("|"),
      piprop: "name",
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
      if (page.missing || !page.pageimage) continue;
      byTitle.set(page.title, page.pageimage);
    }
    for (const title of batch) {
      const step1 = normalized.get(title) ?? title;
      const step2 = redirects.get(step1) ?? step1;
      const image =
        byTitle.get(step2) ?? byTitle.get(step1) ?? byTitle.get(title);
      if (image) images.set(title, image);
    }
    if (index < batches.length - 1) await sleep(DELAY_MS);
  }
  return images;
}

/** Commons file metadata for up to fifty titles per request. */
export async function resolveImages(fileNames) {
  const images = new Map();
  const batches = chunk([...new Set(fileNames)], BATCH);
  for (const [index, batch] of batches.entries()) {
    const data = await api(COMMONS_API, {
      action: "query",
      prop: "imageinfo",
      titles: batch.map((name) => `File:${name}`).join("|"),
      iiprop: "url|size|mime|extmetadata",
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
      /* imageinfo can exist for a PDF, DJVU or audio file. An SVG is usually a
         map, route diagram or logo, not a photograph of the place. Only a
         raster image belongs in a page hero. */
      if (!/^image\//i.test(info.mime ?? "")) continue;
      if (info.mime === "image/svg+xml") continue;
      if (/\b(?:basemap|locator|diagram|logo|chart)\b/i.test(name)) continue;
      const meta = info.extmetadata ?? {};
      images.set(name, {
        title: page.title.replace(/^File:/, ""),
        mime: info.mime,
        thumbnailUrl: canonicalThumbUrl(info.thumburl ?? info.url),
        width: info.thumbwidth ?? info.width,
        height: info.thumbheight ?? info.height,
        credit: cleanCredit(meta.Artist?.value),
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

/** Commons descriptions are often camera settings or file names; keep prose. */
export function altFrom(description, fallback) {
  const text = (description ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 12 || text.length > 180) return fallback;
  if (/^\S*_\S*$/.test(text)) return fallback;
  if (/\bFile:/i.test(text)) return fallback;
  if (/\.(?:jpe?g|png|gif|tiff?|webp|svg)\b/i.test(text)) return fallback;
  if (/^(own work|self-photographed|photo by|taken (by|with)|camera|exif)/i.test(text)) {
    return fallback;
  }
  return text;
}

/** One shared name/URL row per licence, so each photo keeps an index. */
export function licenceTable(photos) {
  const licences = [...new Set(photos.map((photo) => photo.licence))]
    .sort((left, right) => left.localeCompare(right))
    .map((name) => {
      const photo = photos.find((entry) => entry.licence === name);
      return { name, url: photo.licenceUrl };
    });
  return licences;
}

/**
 * A stable bucket per key, so a record keeps its shard as the catalogue grows.
 * FNV-1a spreads the "mount-…" names that an alphabetical split would pile into
 * one module; each loader repeats this rule.
 */
export function shardKey(value, count) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return String((hash >>> 0) % count).padStart(2, "0");
}

/**
 * Write one shard module per bucket plus the loader index. The record shape is
 * the same `SourcePhoto` the peak sync writes.
 */
export async function writePhotoShards({
  moduleDir,
  photos,
  shardCount,
  meta,
  bucketFunctionName,
  loaderFunctionName,
  metaName,
  docComment,
}) {
  const { mkdir, rm, writeFile } = await import("node:fs/promises");
  const filePage = "https://commons.wikimedia.org/wiki/File:";
  const licences = licenceTable(photos);

  await rm(`${moduleDir}/shards`, { recursive: true, force: true });
  await mkdir(`${moduleDir}/shards`, { recursive: true });

  await writeFile(
    `${moduleDir}/licences.ts`,
    `/** Generated by the photo sync. Licence name and URL. */\nconst LICENCES: readonly (readonly [string, string])[] = [\n${licences
      .map((entry) => `  [${JSON.stringify(entry.name)}, ${JSON.stringify(entry.url)}],`)
      .join("\n")}\n];\n\nexport default LICENCES;\n`,
    "utf8",
  );

  const byShard = new Map();
  for (const photo of photos) {
    const key = shardKey(photo.slug, shardCount);
    if (!byShard.has(key)) byShard.set(key, []);
    byShard.get(key).push(photo);
  }

  for (const [key, shardPhotos] of [...byShard].sort()) {
    const entries = shardPhotos
      .map((photo) => {
        const index = licences.findIndex((entry) => entry.name === photo.licence);
        const licence = licences[index];
        const record = {
          src: canonicalThumbUrl(photo.thumbnailUrl),
          width: photo.width,
          height: photo.height,
          alt: photo.alt,
          caption: photo.caption,
          credit: photo.credit,
          licence: licence?.name ?? photo.licence,
          licenceUrl: licence?.url ?? photo.licenceUrl,
          filePage: photo.filePage || filePage + photo.title.replace(/ /g, "_"),
        };
        return `  ${JSON.stringify(photo.slug)}: ${JSON.stringify(record)},`;
      })
      .join("\n");
    await writeFile(
      `${moduleDir}/shards/${key}.ts`,
      `import type { SourcePhoto } from "../../../types/photos";\n\n/** Generated by the photo sync. ${shardPhotos.length} photographs. */\nconst SHARD: Record<string, SourcePhoto> = {\n${entries}\n};\n\nexport default SHARD;\n`,
      "utf8",
    );
  }

  await writeFile(
    `${moduleDir}/index.ts`,
    `import type { SourcePhoto } from "../../types/photos";

/**
 * ${docComment}
 *
 * Generated by the photo sync on ${new Date().toISOString().slice(0, 10)}.
 * Do not edit by hand.
 *
 * Source: Wikimedia Commons. Images are served from upload.wikimedia.org as
 * ${meta.thumbnailWidth} px thumbnails; each credit links the file page, where
 * the licence lives. Records are spread over ${shardCount} stable hash buckets,
 * so a page loads one small module.
 */
export const ${metaName} = {
${Object.entries(meta)
  .map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`)
  .join("\n")}
} as const;

const SHARDS = import.meta.glob("./shards/*.ts") as Record<
  string,
  () => Promise<{ default: Record<string, SourcePhoto> }>
>;

/** Which bucket holds this key; the sync script repeats this rule. */
export function ${bucketFunctionName}(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return String((hash >>> 0) % ${metaName}.bucketCount).padStart(2, "0");
}

/** The shard for this record, loaded on demand and cached by the bundler. */
export async function ${loaderFunctionName}(
  value: string,
): Promise<SourcePhoto | null> {
  const load = SHARDS[\`./shards/\${${bucketFunctionName}(value)}.ts\`];
  if (!load) return null;
  const shard = await load();
  return shard.default[value] ?? null;
}
`,
    "utf8",
  );

  return licences;
}
