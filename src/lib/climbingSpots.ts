import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { slugify } from "./slugify";

/**
 * A climbing location from the generated OpenBeta snapshot.
 *
 * This is a place, not a route inventory: the record carries the name, the
 * hierarchy, coordinates and the stable source key. Mountain Project content is
 * never stored; a numeric key only builds the outbound area URL.
 */
export type ClimbingSpotKind = "area" | "crag" | "boulder_area";

/** The styles OpenBeta aggregates from the climbs recorded under an area. */
export const SPOT_DISCIPLINE_LABELS = {
  trad: "Trad",
  sport: "Sport",
  bouldering: "Boulder",
  deepwatersolo: "Deep water solo",
  alpine: "Alpine",
  snow: "Snow",
  ice: "Ice",
  mixed: "Mixed",
  aid: "Aid",
  tr: "Top rope",
} as const;

export type SpotDiscipline = keyof typeof SPOT_DISCIPLINE_LABELS;

export interface SpotDisciplineCount {
  id: SpotDiscipline;
  count: number;
}

export interface ClimbingSpot {
  slug: string;
  name: string;
  key: string;
  country: string;
  region: string;
  lat: number | null;
  lon: number | null;
  kind: ClimbingSpotKind;
  /** Parent spot key, or null when the parent is a country/state not published. */
  parentKey: string | null;
  /** Shards that hold this spot's direct children. */
  childBuckets: number[];
  /** Sourced climbing styles with at least one recorded climb, highest first. */
  disciplines: SpotDisciplineCount[];
  mountainProjectId: string | null;
  mountainProjectUrl: string;
  /** Lower-case name, region and country for the client-side filter. */
  searchText: string;
}

type SpotKindCode = "a" | "c" | "b";
type RawSpot = [
  name: string,
  key: string,
  country: string,
  region: string,
  lat: number | null,
  lon: number | null,
  kind: SpotKindCode,
  parentKey: string | null,
  childBuckets: number[],
  disciplines: [code: string, count: number][],
];

const DATA_ROOT = "/data/climbing-spots";
const KIND_BY_CODE: Record<SpotKindCode, ClimbingSpotKind> = {
  a: "area",
  c: "crag",
  b: "boulder_area",
};
const collator = new Intl.Collator("en", { sensitivity: "base" });

/** A URL-safe identity. The key keeps repeated place names from colliding. */
export function climbingSpotSlug(name: string, key: string): string {
  return `${slugify(name)}-${key}`;
}

/** Parse the stable key back out of a spot URL, or null for another page. */
export function climbingSpotKeyFromSlug(slug: string): string | null {
  const separator = slug.lastIndexOf("-");
  if (separator < 0) return null;
  const key = slug.slice(separator + 1);
  return /^(?:\d+|ob[0-9a-f]{12})$/.test(key) ? key : null;
}

/** Which generated shard holds this key. Mirrors the importer's bucket rule. */
export function bucketForKey(key: string): number {
  const { bucketCount } = CLIMBING_SPOTS_META;
  if (/^\d+$/.test(key)) return Number(key) % bucketCount;
  return Number.parseInt(key.slice(2, 10), 16) % bucketCount;
}

/**
 * Mountain Project link for a spot.
 *
 * A numeric key is a Mountain Project area id, so it opens that exact area.
 * OpenBeta areas without an id fall back to a name search; no page is guessed.
 */
export function mountainProjectUrl(name: string, key: string): string {
  return /^\d+$/.test(key)
    ? `https://www.mountainproject.com/area/${key}`
    : `https://www.mountainproject.com/search?q=${encodeURIComponent(name)}`;
}

function toSpot(row: RawSpot): ClimbingSpot {
  const [
    name,
    key,
    country,
    region,
    lat,
    lon,
    kindCode,
    parentKey,
    childBuckets,
    disciplines,
  ] = row;
  return {
    slug: climbingSpotSlug(name, key),
    name,
    key,
    country,
    region,
    lat,
    lon,
    kind: KIND_BY_CODE[kindCode],
    parentKey,
    childBuckets,
    disciplines: disciplines
      .filter(
        ([code, total]) =>
          code in SPOT_DISCIPLINE_LABELS &&
          Number.isFinite(total) &&
          total > 0,
      )
      .map(([code, total]) => ({
        id: code as SpotDiscipline,
        count: total,
      }))
      .sort(
        (a, b) =>
          b.count - a.count || a.id.localeCompare(b.id),
      ),
    mountainProjectId: /^\d+$/.test(key) ? key : null,
    mountainProjectUrl: mountainProjectUrl(name, key),
    searchText: `${name} ${region} ${country}`.toLowerCase(),
  };
}

const bucketCache = new Map<number, Promise<RawSpot[]>>();

function loadBucket(bucket: number): Promise<RawSpot[]> {
  const cached = bucketCache.get(bucket);
  if (cached) return cached;

  const pending = (async () => {
    const response = await fetch(`${DATA_ROOT}/${bucket}.json.gz`);
    if (!response.ok) {
      throw new Error(
        `The climbing spot index returned HTTP ${response.status}.`,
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
          "This browser cannot decompress the climbing spot catalogue.",
        );
      }
      const stream = new Blob([compressed])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      text = await new Response(stream).text();
    } else {
      text = new TextDecoder().decode(bytes);
    }

    return JSON.parse(text) as RawSpot[];
  })();

  bucketCache.set(bucket, pending);
  pending.catch(() => bucketCache.delete(bucket));
  return pending;
}

let allSpots: Promise<ClimbingSpot[]> | null = null;

/** Load all 32 shards once and keep the merged, name-sorted result. */
export function loadClimbingSpots(): Promise<ClimbingSpot[]> {
  if (allSpots) return allSpots;

  allSpots = Promise.all(
    Array.from({ length: CLIMBING_SPOTS_META.bucketCount }, (_, bucket) =>
      loadBucket(bucket),
    ),
  )
    .then((buckets) =>
      buckets
        .flat()
        .map(toSpot)
        .sort((a, b) => collator.compare(a.name, b.name)),
    )
    .catch((error: unknown) => {
      allSpots = null;
      throw error;
    });

  return allSpots;
}

/** Load one shard for a direct spot page rather than the whole catalogue. */
export async function loadClimbingSpot(
  slug: string,
): Promise<ClimbingSpot | undefined> {
  const key = climbingSpotKeyFromSlug(slug);
  if (!key) return undefined;

  const rows = await loadBucket(bucketForKey(key));
  const row = rows.find((candidate) => candidate[1] === key);
  return row ? toSpot(row) : undefined;
}

/** Load a spot by its stable key, for a parent link or a hierarchy walk. */
export async function loadClimbingSpotByKey(
  key: string,
): Promise<ClimbingSpot | undefined> {
  const rows = await loadBucket(bucketForKey(key));
  const row = rows.find((candidate) => candidate[1] === key);
  return row ? toSpot(row) : undefined;
}

/**
 * A short list for a catalogue row or search result. A style must reach a
 * fifth of the area's leading count to be named, so six sport climbs under a
 * 3,000-problem boulder field do not turn it into a sport area; the place page
 * still shows every style and count.
 */
export function spotDisciplineSummary(
  spot: ClimbingSpot,
  limit = 3,
): string {
  const top = spot.disciplines[0];
  if (!top) return "";
  const cutoff = top.count * 0.2;
  return spot.disciplines
    .filter((discipline, index) => index === 0 || discipline.count >= cutoff)
    .slice(0, limit)
    .map((discipline) => SPOT_DISCIPLINE_LABELS[discipline.id])
    .join(" · ");
}

/** The full style list with the recorded climb counts, for a place page. */
export function spotDisciplineDetail(spot: ClimbingSpot): string {
  return spot.disciplines
    .map(
      (discipline) =>
        `${SPOT_DISCIPLINE_LABELS[discipline.id]} ${discipline.count.toLocaleString("en-US")}`,
    )
    .join(" · ");
}

/**
 * Direct sub-areas of one spot. Only the parent's declared child shards are
 * fetched, so a crag page does not need the whole world index. A missing
 * child record is left out rather than turned into an invented name.
 */
export async function loadClimbingSpotChildren(
  spot: ClimbingSpot,
): Promise<ClimbingSpot[]> {
  if (!spot.childBuckets.length) return [];
  const buckets = await Promise.all(spot.childBuckets.map(loadBucket));
  return buckets
    .flat()
    .filter((row) => row[7] === spot.key)
    .map(toSpot)
    .sort((a, b) => collator.compare(a.name, b.name));
}
