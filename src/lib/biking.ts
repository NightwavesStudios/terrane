import index from "../../data/biking/trails/index.json";

/**
 * The mountain-biking catalogue.
 *
 * One record is one whole trail. A riding area and a bike park are separate
 * records of their own kind; a trail never borrows the name of the area that
 * owns it. The data gate (`npm run validate:biking`) proves every published
 * record carries a line, a length that matches that line and a source with a
 * licence; this loader reads the same built file and is the only place the app
 * gets a trail from.
 *
 * The lines live in `data/biking/geometry/<region>.json`, next to the records
 * and not inside them, so a record stays readable. They are loaded here for the
 * trail page only; no map layer draws them yet.
 */

export type BikingActivity =
  | "mountain-biking"
  | "gravel-cycling"
  | "road-cycling";

export type TrailStatus = "open" | "closed" | "seasonal" | "unverified";

/**
 * How access was checked. `official` means a land-manager or operator page
 * states mountain biking for the area. `map-only` means the name and line come
 * from OpenStreetMap and no page confirms them; such a trail ranks below a
 * verified one and says so on its page.
 */
export type TrailAccess = "official" | "map-only";

export type TrailKind = "trail" | "riding-area" | "bike-park";

export interface BikingSource {
  name: string;
  url: string;
  tier: number;
  licence: string;
  retrieved: string;
}

export interface TrailDifficulty {
  /** The scale the source uses, for example `mtb:scale`. */
  system: string;
  /** The value exactly as the source gives it. */
  value: string;
  values?: string[];
}

export interface BikeTrail {
  id: string;
  slug: string;
  name: string;
  kind: TrailKind;
  activities: BikingActivity[];
  regionId: string;
  region: string;
  country: string;
  parentArea: string;
  parentAreaId?: string;
  trailType: string;
  difficulty: TrailDifficulty | null;
  lengthKm: number;
  ascentM: number | null;
  descentM: number | null;
  surface: string | null;
  direction: string | null;
  accessKind: TrailAccess;
  status: TrailStatus;
  statusBasis: string;
  accessNote: string;
  summary: string;
  start: { lat: number; lon: number };
  geometryFile: string;
  source: BikingSource;
  accessSource: BikingSource | null;
}

export interface RidingArea {
  id: string;
  slug: string;
  name: string;
  kind: "riding-area" | "bike-park";
  regionId: string;
  region: string;
  country: string;
  source: BikingSource;
}

interface GeometryShard {
  regionId: string;
  lines: Record<string, [number, number][]>;
}

interface TrailShard {
  regionId: string;
  region: string;
  country: string;
  trails: BikeTrail[];
  areas: RidingArea[];
}

const GEOMETRY = import.meta.glob<GeometryShard>(
  "../../data/biking/geometry/*.json",
  { eager: true, import: "default" },
);
const REGION_SHARDS = import.meta.glob<TrailShard>(
  "../../data/biking/trails/*.json",
  { eager: true, import: "default" },
);

/* The glob key is the path; the shard names its own region. */
const LINES: Record<string, Record<string, [number, number][]>> = {};
for (const shard of Object.values(GEOMETRY)) {
  LINES[shard.regionId] = shard.lines;
}

/* The index says which region files exist and carries the counts. A list page
   needs every region, so the loader joins the shards the index lists; a
   region-only call reads its one shard from that map. */
const SHARDS_BY_REGION = new Map<string, TrailShard>();
const ALL_TRAILS: BikeTrail[] = [];
const ALL_AREAS: RidingArea[] = [];
for (const row of index.regions) {
  const shard = REGION_SHARDS[`../../data/biking/trails/${row.file}`];
  if (!shard) throw new Error(`biking: missing region shard ${row.file}`);
  SHARDS_BY_REGION.set(row.regionId, shard);
  ALL_TRAILS.push(...shard.trails);
  ALL_AREAS.push(...shard.areas);
}
function trailRank(trail: BikeTrail): number {
  return trail.accessKind === "official" ? 0 : 1;
}
ALL_TRAILS.sort(
  (left, right) =>
    trailRank(left) - trailRank(right) || left.name.localeCompare(right.name),
);
ALL_AREAS.sort((left, right) => left.name.localeCompare(right.name));

export const TRAILS: readonly BikeTrail[] = ALL_TRAILS;
export const TRAIL_COUNT = index.counts.published;
export const RIDING_AREAS: readonly RidingArea[] = ALL_AREAS;

/** The three riding categories, in the order the group lists them. */
export const RIDING_CATEGORIES: readonly {
  id: BikingActivity;
  label: string;
}[] = [
  { id: "mountain-biking", label: "Mountain Biking" },
  { id: "gravel-cycling", label: "Gravel Cycling" },
  { id: "road-cycling", label: "Road Cycling" },
];

export const TRAIL_STATUS_LABELS: Record<TrailStatus, string> = {
  open: "Open",
  closed: "Closed",
  seasonal: "Seasonal",
  unverified: "Not confirmed",
};

export const TRAIL_ACCESS_LABELS: Record<TrailAccess, string> = {
  official: "Official page",
  "map-only": "Map data only",
};

/** The access badge a trail shows: a verified page, or map data only. */
export function trailAccessLabel(trail: BikeTrail): string {
  return TRAIL_ACCESS_LABELS[trail.accessKind] ?? TRAIL_ACCESS_LABELS["map-only"];
}

export const OFFICIAL_TRAIL_COUNT = index.counts.official;
export const MAP_ONLY_TRAIL_COUNT = index.counts.mapOnly;

const TRAIL_BY_SLUG = new Map(TRAILS.map((trail) => [trail.slug, trail]));

/** One trail by its stable slug. */
export function loadTrail(slug: string): BikeTrail | undefined {
  return TRAIL_BY_SLUG.get(slug);
}

/** Every trail of one region, the unit the catalogue was collected in. */
export function trailsInRegion(regionId: string): BikeTrail[] {
  return SHARDS_BY_REGION.get(regionId)?.trails ?? [];
}

/** The line of one trail as `[lon, lat]` pairs, or null when none is stored. */
export function trailLine(trail: BikeTrail): [number, number][] | null {
  return LINES[trail.regionId]?.[trail.id] ?? null;
}

/** Load one region's geometry shard on demand for the trail page. */
export async function loadTrailLine(
  trail: BikeTrail,
): Promise<[number, number][] | null> {
  const cached = trailLine(trail);
  if (cached) return cached;
  if (typeof fetch !== "function") return null;
  try {
    const response = await fetch(`/data/biking/geometry/${trail.regionId}.json`);
    if (!response.ok) return null;
    const shard = (await response.json()) as GeometryShard;
    LINES[trail.regionId] = shard.lines ?? {};
    return trailLine(trail);
  } catch {
    return null;
  }
}

/** The difficulty exactly as the source states it, or null. */
export function difficultyLabel(trail: BikeTrail): string {
  if (!trail.difficulty) return "Not published";
  const { system, value } = trail.difficulty;
  if (system === "mtb:scale") return `MTB scale ${value}`;
  if (system === "mtb:scale:imba") return `IMBA ${value}`;
  return `${system} ${value}`;
}

export function trailLengthLabel(trail: BikeTrail): string {
  return `${trail.lengthKm.toFixed(1)} km`;
}

/**
 * A source value shown as a word. The record keeps the raw tag value, and the
 * page capitalises it: `path` reads as "Path".
 */
export function fieldLabel(value: string | null | undefined): string {
  if (!value) return "Not published";
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/-/g, " ");
}

/** The OSM highway value as a rider reads it: `path` is singletrack. */
export function trailTypeLabel(value: string | null | undefined): string {
  if (!value) return "Not published";
  const words: Record<string, string> = {
    path: "Singletrack",
    track: "Track",
    cycleway: "Cycleway",
    bridleway: "Bridleway",
  };
  return words[value] ?? fieldLabel(value);
}

/** Trails grouped by the riding area that owns them, largest group first. */
export function trailsByArea(trails: readonly BikeTrail[]): {
  area: string;
  official: boolean;
  trails: BikeTrail[];
}[] {
  const groups = new Map<string, BikeTrail[]>();
  for (const trail of trails) {
    const list = groups.get(trail.parentArea) ?? [];
    list.push(trail);
    groups.set(trail.parentArea, list);
  }
  return [...groups.entries()]
    .map(([area, list]) => ({
      area,
      official: list.some((trail) => trail.accessKind === "official"),
      trails: [...list].sort(
        (left, right) =>
          Number(right.accessKind === "official") -
            Number(left.accessKind === "official") || left.name.localeCompare(right.name),
      ),
    }))
    .sort(
      (left, right) =>
        Number(right.official) - Number(left.official) ||
        right.trails.length - left.trails.length ||
        left.area.localeCompare(right.area),
    );
}

/** The counts on the group tabs, from the built data and never typed. */
export function trailCountFor(activity: BikingActivity): number {
  return TRAILS.filter((trail) => trail.activities.includes(activity)).length;
}

/** A simple plan projection of a line for the small trail sketch. */
export function lineSketch(
  line: [number, number][],
  width = 320,
  height = 120,
  padding = 8,
): string {
  if (line.length < 2) return "";
  const lons = line.map((point) => point[0]);
  const lats = line.map((point) => point[1]);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const spanLon = maxLon - minLon || 1e-6;
  const spanLat = maxLat - minLat || 1e-6;
  const scale = Math.min(
    (width - padding * 2) / spanLon,
    (height - padding * 2) / spanLat,
  );
  const offsetX = (width - spanLon * scale) / 2;
  const offsetY = (height - spanLat * scale) / 2;
  return line
    .map((point, index) => {
      const x = offsetX + (point[0] - minLon) * scale;
      /* Latitude grows north, the SVG y grows down. */
      const y = height - offsetY - (point[1] - minLat) * scale;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}
