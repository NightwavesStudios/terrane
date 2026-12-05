import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { countryName } from "./countries";
import { slugify } from "./slugify";

/**
 * A climbing location from the generated OpenBeta snapshot.
 *
 * This is a place, not a route inventory: the record carries the name, the
 * hierarchy, coordinates and the stable source key. Mountain Project content is
 * never stored; a numeric key only builds the outbound area URL.
 */
export type ClimbingSpotKind = "area" | "crag" | "boulder_area";

export const SPOT_KIND_LABELS: Record<ClimbingSpotKind, string> = {
  area: "Area",
  crag: "Crag",
  boulder_area: "Bouldering area",
};

/**
 * The styles OpenBeta aggregates from the climbs recorded under an area, in the
 * order the Places style filter presents them.
 */
export const SPOT_DISCIPLINE_LABELS = {
  trad: "Trad",
  sport: "Sport",
  bouldering: "Boulder",
  ice: "Ice",
  mixed: "Mixed",
  alpine: "Alpine",
  aid: "Aid",
  tr: "Top rope",
  snow: "Snow",
  deepwatersolo: "Deep water solo",
} as const;

export type SpotDiscipline = keyof typeof SPOT_DISCIPLINE_LABELS;

/** Every style, in the labels' display order. */
export const SPOT_DISCIPLINES = Object.keys(
  SPOT_DISCIPLINE_LABELS,
) as readonly SpotDiscipline[];

export interface SpotDisciplineCount {
  id: SpotDiscipline;
  count: number;
}

/**
 * How much the source coordinate can be trusted.
 *
 * `coarse` is a whole-degree point (54, -2): OpenBeta uses that shape as a
 * regional default, so it is not a surveyed location. `missing` covers 0,0
 * and absent coordinates. Both stay in the catalogue; neither is used for
 * distance or map placement.
 */
export type SpotCoordinateQuality = "mapped" | "coarse" | "missing";

/**
 * How the catalogue row is evidenced.
 *
 * `verified` is an independent English Wikipedia/Wikidata identity; `recorded`
 * covers a recorded climb or a container whose sub-area supplies activity
 * (`hasRecordedClimbs` tells them apart); `source` means OpenBeta lists the
 * area but records no climb total and no active sub-area. Source-only is never
 * presented as verified.
 */
export type SpotVerification = "verified" | "recorded" | "source";

export const SPOT_VERIFICATION_LABELS: Record<SpotVerification, string> = {
  verified: "Verified",
  recorded: "Recorded climbs",
  source: "Source only",
};

export const SPOT_CONTAINER_NOTE =
  "OpenBeta records no climb total on this area itself. It stays published because a recorded or verified sub-area is active; that is not a route count for this record.";

export const SPOT_VERIFICATION_NOTES: Record<SpotVerification, string> = {
  verified:
    "An exact English Wikipedia article and its Wikidata point identify this place; that is identity evidence, not a booking, access or route check.",
  recorded:
    "OpenBeta aggregates at least one climb under this area or a descendant. The totals are not a route count for this record.",
  source:
    "This is a source-only OpenBeta climbing area with a numeric Mountain Project directory id, but no recorded climb total under it. It is published as directory evidence, not as verified; a missing total is not a claim that the area is closed or unclimbable.",
};

export const SPOT_COORDINATE_LABELS: Record<SpotCoordinateQuality, string> = {
  mapped: "Mapped location",
  coarse: "Approximate source location",
  missing: "Location not published",
};

/** Classify a coordinate without inventing precision the source does not have. */
export function coordinateQualityOf(
  lat: number | null,
  lon: number | null,
): SpotCoordinateQuality {
  if (
    lat === null ||
    lon === null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    (lat === 0 && lon === 0)
  ) {
    return "missing";
  }
  return Number.isInteger(lat) && Number.isInteger(lon) ? "coarse" : "mapped";
}

export interface ClimbingSpot {
  slug: string;
  name: string;
  key: string;
  country: string;
  region: string;
  lat: number | null;
  lon: number | null;
  /** Whether the coordinate is precise enough to place or measure from. */
  coordinateQuality: SpotCoordinateQuality;
  /** Independent identity, recorded climbs, or source-only. */
  verification: SpotVerification;
  /** The exact English Wikipedia article for a verified record. */
  verifiedArticle: string | null;
  /** OpenBeta's aggregated climbs under the area; 0 is unknown, not “none”. */
  climbTotal: number;
  /** A recorded climb exists on this row or a descendant. */
  hasRecordedClimbs: boolean;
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
  auditCode: 2 | 1 | 3 | 0,
  verifiedArticle: string | null,
  hasRecorded: 0 | 1,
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

/** The exact English Wikipedia article a verified record was matched to. */
export function verifiedArticleUrl(article: string | null): string | null {
  if (!article) return null;
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(
    article.replace(/ /g, "_"),
  )}`;
}

/** Decode the few HTML entities that survive in the source's place names. */
export function cleanSourceName(value: string): string {
  const decoded = value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  /* OpenBeta keeps occasional Markdown emphasis, list markers and source
     ordering in a name (`-Camden Hills`, `**Christmas Tree Pass Bouldering**`,
     `7. Garfield Crag`). Strip them for the label only; the slug still comes
     from the raw name, so existing links keep working. */
  const cleaned = decoded
    .replace(/^[-–—•*]+\s*|\s*[-–—•*]+$/g, "")
    .replace(/^\d+\.\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || decoded;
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
    auditCode,
    verifiedArticle,
    hasRecorded,
  ] = row;
  /* Keep the URL derived from the source name so existing links keep working;
     only the label shown on screen is decoded. */
  const displayName = cleanSourceName(name);
  const displayCountry = countryName(country);
  const parsedDisciplines = disciplines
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
    );
  return {
    slug: climbingSpotSlug(name, key),
    name: displayName,
    key,
    country: displayCountry,
    region,
    lat,
    lon,
    coordinateQuality: coordinateQualityOf(lat, lon),
    verification:
      auditCode === 2
        ? "verified"
        : auditCode === 3
          ? "source"
          : "recorded",
    verifiedArticle:
      auditCode === 2 && typeof verifiedArticle === "string"
        ? verifiedArticle
        : null,
    climbTotal: parsedDisciplines.reduce(
      (total, discipline) => total + discipline.count,
      0,
    ),
    hasRecordedClimbs: hasRecorded === 1,
    kind: KIND_BY_CODE[kindCode],
    parentKey,
    childBuckets,
    disciplines: parsedDisciplines,
    mountainProjectId: /^\d+$/.test(key) ? key : null,
    mountainProjectUrl: mountainProjectUrl(name, key),
    searchText: `${displayName} ${region} ${displayCountry}`.toLowerCase(),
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
        `The climbing area index returned HTTP ${response.status}.`,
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
          "This browser cannot decompress the climbing area catalogue.",
        );
      }
      const stream = new Blob([compressed])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      text = await new Response(stream).text();
    } else {
      text = new TextDecoder().decode(bytes);
    }

    /* Suppressed rows stay in the shard for the audit, not for the app. An
       unaudited shard has no code and is treated as publishable. */
    return (JSON.parse(text) as RawSpot[]).filter(
      (row) => row[10] !== 0,
    );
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

/** True when OpenBeta recorded at least one climb of this style under the spot. */
export function spotHasDiscipline(
  spot: ClimbingSpot,
  discipline: SpotDiscipline,
): boolean {
  return spot.disciplines.some(
    (entry) => entry.id === discipline && entry.count > 0,
  );
}

/** How many spots carry each style, for a filter's option counts. */
export function countSpotsByDiscipline(
  spots: ClimbingSpot[],
): Map<SpotDiscipline, number> {
  const counts = new Map<SpotDiscipline, number>();
  for (const spot of spots) {
    for (const discipline of spot.disciplines) {
      if (discipline.count <= 0) continue;
      counts.set(discipline.id, (counts.get(discipline.id) ?? 0) + 1);
    }
  }
  return counts;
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

export interface SpotHierarchyStats {
  /** Direct children in the published OpenBeta hierarchy. */
  children: number;
  /** Every published descendant, at any depth. */
  descendants: number;
  /** Steps from the published root. A root is depth 0. */
  depth: number;
}

/**
 * Count the published hierarchy without inventing missing levels.
 *
 * OpenBeta is a parent/child graph with no country or state records. Depth is
 * measured from the top record it actually publishes, not from an assumed
 * administrative level. Cycles are treated as a broken edge rather than
 * followed.
 */
export function buildSpotHierarchyStats(
  spots: ClimbingSpot[],
): Map<string, SpotHierarchyStats> {
  const byKey = new Map(spots.map((spot) => [spot.key, spot]));
  const children = new Map<string, string[]>();
  for (const spot of spots) {
    if (!spot.parentKey) continue;
    const siblings = children.get(spot.parentKey);
    if (siblings) siblings.push(spot.key);
    else children.set(spot.parentKey, [spot.key]);
  }

  const depths = new Map<string, number>();
  function depthOf(key: string, visiting: Set<string>): number {
    const cached = depths.get(key);
    if (cached !== undefined) return cached;
    const spot = byKey.get(key);
    if (!spot?.parentKey || !byKey.has(spot.parentKey) || visiting.has(key)) {
      depths.set(key, 0);
      return 0;
    }
    visiting.add(key);
    const depth = 1 + depthOf(spot.parentKey, visiting);
    visiting.delete(key);
    depths.set(key, depth);
    return depth;
  }

  const descendants = new Map<string, number>();
  function countDescendants(key: string, visiting: Set<string>): number {
    const cached = descendants.get(key);
    if (cached !== undefined) return cached;
    if (visiting.has(key)) return 0;
    visiting.add(key);
    let total = 0;
    for (const child of children.get(key) ?? []) {
      total += 1 + countDescendants(child, visiting);
    }
    visiting.delete(key);
    descendants.set(key, total);
    return total;
  }

  const stats = new Map<string, SpotHierarchyStats>();
  for (const spot of spots) {
    stats.set(spot.key, {
      children: children.get(spot.key)?.length ?? 0,
      descendants: countDescendants(spot.key, new Set()),
      depth: depthOf(spot.key, new Set()),
    });
  }
  return stats;
}

export type SpotRole =
  | "regional_area"
  | "climbing_area"
  | "crag"
  | "crag_group"
  | "bouldering_area"
  | "destination";

export const SPOT_ROLE_LABELS: Record<SpotRole, string> = {
  regional_area: "Regional climbing area",
  climbing_area: "Climbing area",
  crag: "Crag",
  crag_group: "Crag group",
  bouldering_area: "Bouldering area",
  destination: "Climbing destination",
};

/**
 * A display role derived from source kind and hierarchy position. It is not a
 * claim that OpenBeta classifies the place this way: a root area with children
 * is a regional climbable area, a leaf area is a destination-level record.
 */
export function spotRoleLabel(
  spot: ClimbingSpot,
  stats?: Pick<SpotHierarchyStats, "children">,
): string {
  if (spot.kind === "boulder_area") return SPOT_ROLE_LABELS.bouldering_area;
  if (spot.kind === "crag") {
    return stats?.children
      ? SPOT_ROLE_LABELS.crag_group
      : SPOT_ROLE_LABELS.crag;
  }
  if (!spot.parentKey && stats?.children) {
    return SPOT_ROLE_LABELS.regional_area;
  }
  if (stats?.children) return SPOT_ROLE_LABELS.climbing_area;
  return SPOT_ROLE_LABELS.destination;
}

/** The OpenBeta region label split into its published breadcrumb segments. */
export function spotRegionParts(spot: ClimbingSpot): string[] {
  return spot.region
    .split("›")
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Every published ancestor, root first, ending at the direct parent.
 *
 * Only declared parent keys are followed. A missing ancestor stops the trail;
 * no country or administrative level is invented to fill the gap.
 */
export async function loadClimbingSpotTrail(
  spot: ClimbingSpot,
): Promise<ClimbingSpot[]> {
  const trail: ClimbingSpot[] = [];
  const seen = new Set<string>([spot.key]);
  let parentKey = spot.parentKey;

  while (parentKey && !seen.has(parentKey) && trail.length < 16) {
    const parent = await loadClimbingSpotByKey(parentKey);
    if (!parent) break;
    seen.add(parent.key);
    trail.unshift(parent);
    parentKey = parent.parentKey;
  }

  return trail;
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
