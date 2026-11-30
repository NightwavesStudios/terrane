import { CAVES_META } from "../data/cavesMeta";
import { slugify } from "./slugify";

/**
 * A cave entrance from the generated OpenStreetMap snapshot.
 *
 * The record is an entrance, not a cave survey: it carries the name, country,
 * coordinates, the OSM element id when the extract publishes one, and the
 * outbound links the source records. It never claims that a cave is safe, open
 * or legally accessible.
 */
export interface Cave {
  slug: string;
  name: string;
  key: string;
  country: string;
  lat: number;
  lon: number;
  elevationM: number | null;
  description: string | null;
  altNames: string[];
  website: string | null;
  wikipedia: string | null;
  wikidata: string | null;
  wikipediaUrl: string | null;
  wikidataUrl: string | null;
  osmUrl: string | null;
  osmSearchUrl: string;
  osmType: "node" | "way" | "relation" | null;
  osmId: number | null;
  /** Lower-case name, alternative names and country for the client filter. */
  searchText: string;
}

type RawCave = [
  name: string,
  key: string,
  country: string,
  lat: number,
  lon: number,
  elevationM: number | null,
  description: string | null,
  altNames: string[],
  website: string | null,
  wikipedia: string | null,
  wikidata: string | null,
  osmType: string | null,
  osmId: number | null,
];

const DATA_ROOT = "/data/caves";
const collator = new Intl.Collator("en", { sensitivity: "base" });

/** A URL-safe identity. The key keeps repeated cave names from colliding. */
export function caveSlug(name: string, key: string): string {
  return `${slugify(name || "cave")}-${key}`;
}

/** Parse the stable key back out of a cave URL, or null for another page. */
export function caveKeyFromSlug(slug: string): string | null {
  const separator = slug.lastIndexOf("-");
  if (separator < 0) return null;
  const key = slug.slice(separator + 1);
  return /^(?:[nwr]\d+|h[0-9a-f]{12})$/.test(key) ? key : null;
}

/** Which generated shard holds this key. Mirrors the importer's bucket rule. */
export function caveBucketForKey(key: string): number {
  const { bucketCount } = CAVES_META;
  if (/^[nwr]\d+$/.test(key)) return Number(key.slice(1)) % bucketCount;
  return Number.parseInt(key.slice(1, 9), 16) % bucketCount;
}

function wikipediaUrl(tag: string | null): string | null {
  if (!tag) return null;
  const separator = tag.indexOf(":");
  const language = separator > 0 ? tag.slice(0, separator) : "en";
  const title = separator > 0 ? tag.slice(separator + 1) : tag;
  if (!/^[a-z][a-z-]{1,11}$/i.test(language) || !title) return null;
  return `https://${language.toLowerCase()}.wikipedia.org/wiki/${encodeURIComponent(
    title.replace(/ /g, "_"),
  )}`;
}

function wikidataUrl(tag: string | null): string | null {
  return tag && /^Q\d+$/.test(tag)
    ? `https://www.wikidata.org/wiki/${tag}`
    : null;
}

function osmUrl(
  type: string | null,
  id: number | null,
): string | null {
  return type && id
    ? `https://www.openstreetmap.org/${type}/${id}`
    : null;
}

function osmSearchUrl(name: string, lat: number, lon: number): string {
  return name
    ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(name)}`
    : `https://www.openstreetmap.org/#map=16/${lat}/${lon}`;
}

function toCave(row: RawCave): Cave {
  const [
    name,
    key,
    country,
    lat,
    lon,
    elevationM,
    description,
    altNames,
    website,
    wikipedia,
    wikidata,
    osmType,
    osmId,
  ] = row;
  const type =
    osmType === "node" || osmType === "way" || osmType === "relation"
      ? osmType
      : null;
  return {
    slug: caveSlug(name, key),
    name,
    key,
    country,
    lat,
    lon,
    elevationM,
    description,
    altNames,
    website,
    wikipedia,
    wikidata,
    wikipediaUrl: wikipediaUrl(wikipedia),
    wikidataUrl: wikidataUrl(wikidata),
    osmUrl: osmUrl(type, osmId),
    osmSearchUrl: osmSearchUrl(name, lat, lon),
    osmType: type,
    osmId,
    searchText: `${name} ${altNames.join(" ")} ${country}`.toLowerCase(),
  };
}

const bucketCache = new Map<number, Promise<RawCave[]>>();

function loadBucket(bucket: number): Promise<RawCave[]> {
  const cached = bucketCache.get(bucket);
  if (cached) return cached;

  const pending = (async () => {
    const response = await fetch(`${DATA_ROOT}/${bucket}.json.gz`);
    if (!response.ok) {
      throw new Error(
        `The cave entrance index returned HTTP ${response.status}.`,
      );
    }
    const compressed = await response.arrayBuffer();
    const bytes = new Uint8Array(compressed);
    let text: string;

    /* Some static hosts add Content-Encoding: gzip for a .gz asset, which
       transparently decompresses it before fetch sees the bytes. Sniff the
       gzip magic so the client works with either behaviour. */
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === "undefined") {
        throw new Error(
          "This browser cannot decompress the cave entrance catalogue.",
        );
      }
      const stream = new Blob([compressed])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      text = await new Response(stream).text();
    } else {
      text = new TextDecoder().decode(bytes);
    }

    return JSON.parse(text) as RawCave[];
  })();

  bucketCache.set(bucket, pending);
  pending.catch(() => bucketCache.delete(bucket));
  return pending;
}

let allCaves: Promise<Cave[]> | null = null;

/** Load all 32 shards once and keep the merged, name-sorted result. */
export function loadCaves(): Promise<Cave[]> {
  if (allCaves) return allCaves;

  allCaves = Promise.all(
    Array.from({ length: CAVES_META.bucketCount }, (_, bucket) =>
      loadBucket(bucket),
    ),
  )
    .then((buckets) =>
      buckets
        .flat()
        .map(toCave)
        .sort((a, b) => {
          if (Boolean(a.name) !== Boolean(b.name)) return a.name ? -1 : 1;
          return (
            collator.compare(a.name || "Unnamed", b.name || "Unnamed") ||
            collator.compare(a.country, b.country)
          );
        }),
    )
    .catch((error: unknown) => {
      allCaves = null;
      throw error;
    });

  return allCaves;
}

/** Load one shard for a direct cave page rather than the whole catalogue. */
export async function loadCave(slug: string): Promise<Cave | undefined> {
  const key = caveKeyFromSlug(slug);
  if (!key) return undefined;

  const rows = await loadBucket(caveBucketForKey(key));
  const row = rows.find((candidate) => candidate[1] === key);
  return row ? toCave(row) : undefined;
}

/** A name search for the entrances whose source did not publish an OSM id. */
export function wikipediaSearchUrl(name: string): string | null {
  return name
    ? `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(name)}`
    : null;
}
