import { CAVES_META } from "../data/cavesMeta";
import {
  type CaveAccessKey,
  type CaveAuditKey,
  caveAccessClassForCode,
  caveAuditClassForCode,
} from "./caveAudit";
import { countryName } from "./countries";
import { slugify } from "./slugify";

/**
 * A mapped cave entrance from the generated OpenStreetMap snapshot.
 *
 * The record is an entrance, not a cave survey: it carries the name, country,
 * coordinates, the OSM element id when the extract publishes one, the visitor
 * tags the source records and the outbound links. It never claims that a cave
 * is safe, open or legally accessible.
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
  operator: string | null;
  openingHours: string | null;
  phone: string | null;
  address: string | null;
  wheelchair: string | null;
  capacity: number | null;
  /** Stable key of the cave record this entrance belongs to. */
  systemKey: string;
  /** Shards that hold every entrance of the same cave. */
  systemBuckets: number[];
  /** The shared cave name, without a trailing entrance qualifier. */
  systemName: string;
  /** Lower-case names, alternative names and country for the client filter. */
  searchText: string;
  /** Deterministic audit classification stored in the generated shard. */
  auditClass: CaveAuditKey;
  auditLabel: string;
  /** Public-access evidence; only `open` records load publicly. */
  accessClass: CaveAccessKey;
  accessLabel: string;
  accessReason: string;
  accessQid: string | null;
  /** False records stay in the shard as audit evidence but never load publicly. */
  published: boolean;
}

/**
 * One cave record: the map unit and the page.
 *
 * Entrances are grouped by a shared Wikipedia/Wikidata item, or by a shared
 * normalized name within 2 km in the same country. The grouping is derived; it
 * does not claim that the passages connect.
 */
export interface CaveSystem {
  key: string;
  slug: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  elevationM: number | null;
  primary: Cave;
  entrances: Cave[];
  /** Every entrance name and alternative name, lower-cased for search. */
  searchText: string;
  auditClass: CaveAuditKey;
  auditLabel: string;
  accessClass: CaveAccessKey;
  accessLabel: string;
  accessReason: string;
  accessQid: string | null;
}

export interface CaveSystemPage {
  system: CaveSystem;
  requested: Cave;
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
  operator: string | null,
  openingHours: string | null,
  phone: string | null,
  address: string | null,
  wheelchair: string | null,
  capacity: number | null,
  systemKey: string,
  systemBuckets: number[],
  systemName: string,
  auditCode: number,
  accessCode: number,
  accessReason: string | null,
  accessQid: string | null,
];

const DATA_ROOT = "/data/caves";
const collator = new Intl.Collator("en", { sensitivity: "base" });

/** A URL-safe identity for one entrance. The key keeps names from colliding. */
export function caveSlug(name: string, key: string): string {
  return `${slugify(name || "cave")}-${key}`;
}

/** The page URL for a cave record, built from its primary entrance. */
export function caveSystemSlug(cave: Cave): string {
  return caveSlug(cave.systemName || cave.name || "cave", cave.systemKey);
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

function osmUrl(type: string | null, id: number | null): string | null {
  return type && id ? `https://www.openstreetmap.org/${type}/${id}` : null;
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
    operator,
    openingHours,
    phone,
    address,
    wheelchair,
    capacity,
    systemKey,
    systemBuckets,
    systemName,
    auditCode,
    accessCode,
    accessReason,
    accessQid,
  ] = row;
  const audit = caveAuditClassForCode(auditCode);
  const access = caveAccessClassForCode(accessCode);
  const type =
    osmType === "node" || osmType === "way" || osmType === "relation"
      ? osmType
      : null;
  const displayCountry = countryName(country);
  return {
    slug: caveSlug(name, key),
    name,
    key,
    country: displayCountry,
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
    operator,
    openingHours,
    phone,
    address,
    wheelchair,
    capacity,
    systemKey,
    systemBuckets,
    systemName,
    searchText: `${name} ${altNames.join(" ")} ${displayCountry}`.toLowerCase(),
    auditClass: audit.key,
    auditLabel: audit.label,
    accessClass: access.key,
    accessLabel: access.label,
    accessReason: accessReason ?? access.label,
    accessQid,
    published: audit.published && access.published,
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

function sortEntrances(entrances: Cave[]): Cave[] {
  return entrances.slice().sort((a, b) => {
    if (a.key === a.systemKey && b.key !== b.systemKey) return -1;
    if (b.key === b.systemKey && a.key !== a.systemKey) return 1;
    return (
      collator.compare(a.name || "Unnamed cave", b.name || "Unnamed cave") ||
      collator.compare(a.key, b.key)
    );
  });
}

function toSystem(key: string, members: Cave[]): CaveSystem {
  const entrances = sortEntrances(members);
  const primary =
    entrances.find((entrance) => entrance.key === key) ?? entrances[0];
  const name = primary.systemName || primary.name || "Unnamed cave";
  const searchText = `${name} ${primary.country} ${entrances
    .map((entrance) => `${entrance.name} ${entrance.altNames.join(" ")}`)
    .join(" ")}`.toLowerCase();

  return {
    key,
    slug: caveSlug(name, key),
    name,
    country: primary.country,
    lat: primary.lat,
    lon: primary.lon,
    elevationM: primary.elevationM,
    primary,
    entrances,
    searchText,
    auditClass: primary.auditClass,
    auditLabel: primary.auditLabel,
    accessClass: primary.accessClass,
    accessLabel: primary.accessLabel,
    accessReason: primary.accessReason,
    accessQid: primary.accessQid,
  };
}

/** Group the full entrance catalogue into cave records, name-sorted. */
export function buildCaveSystems(caves: Cave[]): CaveSystem[] {
  const groups = new Map<string, Cave[]>();
  for (const cave of caves) {
    const group = groups.get(cave.systemKey);
    if (group) group.push(cave);
    else groups.set(cave.systemKey, [cave]);
  }

  return [...groups.entries()]
    .filter(([, members]) => members.some((cave) => cave.published))
    .map(([key, members]) => toSystem(key, members))
    .sort(
      (a, b) =>
        collator.compare(a.name, b.name) ||
        collator.compare(a.country, b.country),
    );
}

let allCaves: Promise<Cave[]> | null = null;
let allSystems: Promise<CaveSystem[]> | null = null;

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
        .filter((cave) => cave.published)
        .sort((a, b) => {
          if (Boolean(a.name) !== Boolean(b.name)) return a.name ? -1 : 1;
          return (
            collator.compare(a.name || "Unnamed cave", b.name || "Unnamed cave") ||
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

/** Load the catalogue grouped into one record per cave. */
export function loadCaveSystems(): Promise<CaveSystem[]> {
  if (allSystems) return allSystems;
  allSystems = loadCaves()
    .then(buildCaveSystems)
    .catch((error: unknown) => {
      allSystems = null;
      throw error;
    });
  return allSystems;
}

/** Load one shard for a direct cave page rather than the whole catalogue. */
export async function loadCave(slug: string): Promise<Cave | undefined> {
  const key = caveKeyFromSlug(slug);
  if (!key) return undefined;

  const rows = await loadBucket(caveBucketForKey(key));
  const row = rows.find((candidate) => candidate[1] === key);
  if (!row) return undefined;
  const cave = toCave(row);
  return cave.published ? cave : undefined;
}

/**
 * Load a cave page from just the shards its entrances touch.
 *
 * The requested record can be any entrance of the cave; the caller compares
 * `requested.slug` with `system.slug` and redirects to the canonical URL.
 */
export async function loadCaveSystem(
  slug: string,
): Promise<CaveSystemPage | undefined> {
  const key = caveKeyFromSlug(slug);
  if (!key) return undefined;

  const rows = await loadBucket(caveBucketForKey(key));
  const row = rows.find((candidate) => candidate[1] === key);
  if (!row) return undefined;

  const requested = toCave(row);
  if (!requested.published) return undefined;
  const buckets = await Promise.all(
    requested.systemBuckets.map((bucket) => loadBucket(bucket)),
  );
  const members = buckets
    .flat()
    .filter((candidate) => candidate[19] === requested.systemKey)
    .map(toCave)
    .filter((cave) => cave.published);
  if (!members.some((cave) => cave.key === requested.key)) {
    members.push(requested);
  }

  return {
    system: toSystem(requested.systemKey, members),
    requested,
  };
}

/** A name search for the entrances whose source did not publish a Wikipedia link. */
export function wikipediaSearchUrl(name: string): string | null {
  return name
    ? `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(name)}`
    : null;
}
