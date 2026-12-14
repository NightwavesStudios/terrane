import type { AlpineObjective, FerrataRoute } from "./catalogueRows";
import type { Cave, CaveActivity } from "./caving";
import {
  climbingSpotKeyFromSlug,
  type ClimbingSpot,
  type SpotDiscipline,
} from "./climbingSpots";
/** One climbing point in a cell, in the build's order. */
export type SpotCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  kind: "a" | "c" | "b",
  country: string,
  region: string,
  verified: 0 | 1,
  disciplines: [id: string, count: number][],
];

/** One via ferrata route or alpine objective: slug, name, point, verified. */
export type RouteCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  verified: 0 | 1,
];

/** One cave: the route row, then its tabs, country, region and operator. */
export type CaveCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  verified: 0 | 1,
  activities: string,
  country: string,
  region: string,
  operator: string,
];

/**
 * The map's data, by cell.
 *
 * The globe reads a small grid index first: one number per category for every
 * six-degree cell of the world. That is enough to draw a group count over a
 * cell before any place has arrived. The places themselves come one cell at a
 * time, for the cells in view and one ring around them, and every cell is kept
 * once it has loaded, so a zoom in never empties the screen.
 *
 * A cell is fetched once per session. A failed cell is retried once, then
 * reported, so the page can say so in one line instead of drawing a map that
 * looks empty.
 */

export interface GeoBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface CellCounts {
  spot: number;
  ferrata: number;
  alpine: number;
  cave: number;
  biking: number;
}

export interface MapCellIndex {
  /** The cell size in degrees. */
  cell: number;
  columns: number;
  rows: number;
  counts: Map<string, CellCounts>;
}

export interface MapCellPoints {
  spots: ClimbingSpot[];
  ferrata: FerrataRoute[];
  alpine: AlpineObjective[];
  caves: Cave[];
}

export const EMPTY_MAP_CELL_POINTS: MapCellPoints = {
  spots: [],
  ferrata: [],
  alpine: [],
  caves: [],
};

interface CellFile {
  v: 1;
  s?: SpotCellRow[];
  f?: RouteCellRow[];
  a?: RouteCellRow[];
  c?: CaveCellRow[];
}

const INDEX_URL = "/data/map-cells/index.json";
const CELL_ROOT = "/data/map-cells";

let indexPromise: Promise<MapCellIndex> | null = null;
const cellCache = new Map<string, MapCellPoints>();
const cellRequests = new Map<string, Promise<MapCellPoints>>();

/** The grid, loaded once per session. */
export function loadMapCellIndex(): Promise<MapCellIndex> {
  if (!indexPromise) {
    indexPromise = (async () => {
      const response = await fetch(INDEX_URL);
      if (!response.ok) {
        throw new Error(`The map index returned HTTP ${response.status}.`);
      }
      const raw = (await response.json()) as {
        cell: number;
        columns: number;
        rows: number;
        counts: Record<string, [number, number, number, number, number]>;
      };
      const counts = new Map<string, CellCounts>();
      for (const [key, row] of Object.entries(raw.counts ?? {})) {
        counts.set(key, {
          spot: row[0] ?? 0,
          ferrata: row[1] ?? 0,
          alpine: row[2] ?? 0,
          cave: row[3] ?? 0,
          biking: row[4] ?? 0,
        });
      }
      return {
        cell: raw.cell,
        columns: raw.columns,
        rows: raw.rows,
        counts,
      };
    })().catch((error: unknown) => {
      indexPromise = null;
      throw error;
    });
  }
  return indexPromise;
}

/** The two corners of one cell, for drawing its group count. */
export function cellBounds(
  key: string,
  size: number,
): { west: number; east: number; south: number; north: number } | null {
  const [cx, cy] = key.split("-").map(Number);
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  const west = cx * size - 180;
  const south = cy * size - 90;
  return { west, east: west + size, south, north: south + size };
}

/**
 * The cells that touch a view, plus `ring` cells of margin on every side.
 *
 * A view that crosses the antimeridian (west greater than east) is split in
 * two ranges, so the cells on both sides of the date line are asked for.
 */
export function cellsInBounds(
  index: MapCellIndex,
  bounds: GeoBounds,
  ring = 1,
): string[] {
  const size = index.cell;
  const ranges: [number, number][] =
    bounds.west <= bounds.east
      ? [[bounds.west, bounds.east]]
      : [
          [bounds.west, 180],
          [-180, bounds.east],
        ];
  const keys = new Set<string>();
  const minCy = Math.max(
    0,
    Math.floor((bounds.south + 90) / size) - ring,
  );
  const maxCy = Math.min(
    index.rows - 1,
    Math.floor((bounds.north + 90) / size) + ring,
  );
  for (const [west, east] of ranges) {
    const minCx = Math.max(0, Math.floor((west + 180) / size) - ring);
    const maxCx = Math.min(
      index.columns - 1,
      Math.floor((east + 180) / size) + ring,
    );
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const key = `${cx}-${cy}`;
        if (index.counts.has(key)) keys.add(key);
      }
    }
  }
  return [...keys];
}

/** The cell a point belongs to, mirroring the build. */
export function cellKeyFor(lat: number, lon: number, size: number): string {
  return `${Math.floor((lon + 180) / size)}-${Math.floor((lat + 90) / size)}`;
}

const KIND_BY_CODE: Record<"a" | "c" | "b", ClimbingSpot["kind"]> = {
  a: "area",
  c: "crag",
  b: "boulder_area",
};

/**
 * A map row as the rest of the app expects it.
 *
 * The cell carries only what the globe draws and its card shows. The fields
 * that belong to a catalogue row the map never prints (a parent key, a source
 * page, a Mountain Project id) are filled with the empty value, so a map point
 * cannot claim a fact the projection did not carry.
 */
function spotFromCell(row: SpotCellRow): ClimbingSpot {
  const [slug, name, lat, lon, kindCode, country, region, verified, cells] = row;
  const disciplines = cells
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id: id as SpotDiscipline, count }));
  return {
    slug,
    name,
    sectorLabel: false,
    key: climbingSpotKeyFromSlug(slug) ?? slug,
    country,
    region,
    lat,
    lon,
    coordinateQuality: "mapped",
    verification: verified ? "verified" : "recorded",
    verifiedArticle: null,
    climbTotal: disciplines.reduce((total, entry) => total + entry.count, 0),
    hasRecordedClimbs: disciplines.length > 0,
    kind: KIND_BY_CODE[kindCode] ?? "area",
    parentKey: null,
    childBuckets: [],
    disciplines,
    mountainProjectId: null,
    mapPoint: true,
    mountainProjectUrl: "",
    openBetaUrl: null,
    sourceUrl: null,
    sourceTier: null,
    doabilityVerified: verified === 1,
    doabilitySource: null,
    searchText: `${name} ${region} ${country}`.toLowerCase(),
  };
}

function ferrataFromCell(row: RouteCellRow): FerrataRoute {
  const [slug, name, lat, lon, verified] = row;
  return {
    id: slug,
    slug,
    name,
    country: "",
    region: "",
    lat,
    lon,
    verification: verified === 1 ? "verified" : "corroborated",
    evidence: [],
    sources: [],
    lengthM: null,
    lengthText: null,
    elevationGainM: null,
    durationText: null,
    grade: null,
    description: null,
    access: null,
    pointBasis: null,
    pointNote: null,
    season: null,
    status: null,
    fee: null,
    minimumAge: null,
    guided: null,
    features: [],
    operator: null,
    links: [],
    osm: null,
    geometry: null,
  };
}

function alpineFromCell(row: RouteCellRow): AlpineObjective {
  const [slug, name, lat, lon, verified] = row;
  return {
    id: slug,
    slug,
    qid: null,
    name,
    country: "",
    region: "",
    range: "",
    lat,
    lon,
    elevation: null,
    prominence: null,
    place: null,
    score: 0,
    tier: "",
    verification: verified === 1 ? "verified" : "",
    firstAscent: null,
    routes: 0,
    sources: [],
    wikipedia: null,
  };
}

function caveFromCell(row: CaveCellRow): Cave {
  const [slug, name, lat, lon, verified, activities, country, region, operator] = row;
  return {
    id: slug,
    slug,
    name,
    country,
    region,
    caveType: "",
    activities: activities
      .split(" ")
      .filter(Boolean) as CaveActivity[],
    description: "",
    website: "",
    operator,
    accessStatus: "",
    accessEvidence: "",
    verification: verified === 1 ? "VERIFIED" : "",
    lastVerified: "",
    locationDisclosure: "",
    coordinates: { lat, lon, basis: "" },
    experiences: [],
  };
}

function pointsFromFile(file: CellFile): MapCellPoints {
  return {
    spots: (file.s ?? []).map(spotFromCell),
    ferrata: (file.f ?? []).map(ferrataFromCell),
    alpine: (file.a ?? []).map(alpineFromCell),
    caves: (file.c ?? []).map(caveFromCell),
  };
}

async function fetchCell(key: string): Promise<MapCellPoints> {
  const response = await fetch(`${CELL_ROOT}/${key}.json`);
  if (!response.ok) {
    throw new Error(`The map cell returned HTTP ${response.status}.`);
  }
  return pointsFromFile((await response.json()) as CellFile);
}

/**
 * The points of one cell, from memory when it has loaded, otherwise over the
 * network. A failure is retried once; a second failure is thrown so the page
 * can say so. Nothing is cached on failure, so a later tap tries again.
 */
export function loadMapCell(key: string): Promise<MapCellPoints> {
  const cached = cellCache.get(key);
  if (cached) return Promise.resolve(cached);
  const inFlight = cellRequests.get(key);
  if (inFlight) return inFlight;

  const request = (async () => {
    let points: MapCellPoints;
    try {
      points = await fetchCell(key);
    } catch {
      /* One retry, after a moment, before the page is told. */
      await new Promise((resolve) => setTimeout(resolve, 400));
      points = await fetchCell(key);
    }
    cellCache.set(key, points);
    return points;
  })();

  cellRequests.set(key, request);
  request
    .catch(() => undefined)
    .finally(() => cellRequests.delete(key));
  return request;
}

/** Drop every cached cell. Used by a test that needs a cold start. */
export function clearMapCellCache(): void {
  cellCache.clear();
  cellRequests.clear();
  indexPromise = null;
}

/** Join the loaded cells into the four lists the globe draws. */
export function mergeCells(
  cells: Iterable<MapCellPoints>,
): MapCellPoints {
  const merged: MapCellPoints = {
    spots: [],
    ferrata: [],
    alpine: [],
    caves: [],
  };
  for (const cell of cells) {
    merged.spots.push(...cell.spots);
    merged.ferrata.push(...cell.ferrata);
    merged.alpine.push(...cell.alpine);
    merged.caves.push(...cell.caves);
  }
  return merged;
}
