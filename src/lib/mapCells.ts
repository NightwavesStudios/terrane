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

/** One trail in a cell: slug, name, kind, region, length km, the line. */
export type TrailCellRow = [
  slug: string,
  name: string,
  kind: string,
  region: string,
  lengthKm: number,
  line: [number, number][],
];

/** One area in a cell: slug, name, kind, the ring of its real boundary. */
export type AreaCellRow = [
  slug: string,
  name: string,
  kind: string,
  ring: [number, number][],
];

/** One surf break in a cell: slug, name, point, country, region, break type. */
export type SurfCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  country: string,
  region: string,
  breakType: string,
];

/**
 * A trail as the map draws it: one whole line.
 *
 * The line is a shape, not a point. Nothing here carries a pin position: a
 * trail with no line is not on the map at all.
 */
export interface MapTrail {
  slug: string;
  name: string;
  kind: string;
  region: string;
  lengthKm: number;
  line: [number, number][];
}

/** An area the data holds a real boundary for. Never made from a radius. */
export interface MapArea {
  slug: string;
  name: string;
  kind: string;
  ring: [number, number][];
}

/** A surf break as the map draws it: one point at its takeoff. */
export interface MapSurfBreak {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  country: string;
  region: string;
  breakType: string;
}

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
  surf: number;
}

export interface MapCellIndex {
  /** The cell size in degrees. */
  cell: number;
  columns: number;
  rows: number;
  counts: Map<string, CellCounts>;
  /** Shapes use their own, finer grid, so one file never holds a whole state. */
  shapeCell: number;
  shapeColumns: number;
  shapeRows: number;
  shapes: Map<string, { trail: number; area: number }>;
}

export interface MapCellPoints {
  spots: ClimbingSpot[];
  ferrata: FerrataRoute[];
  alpine: AlpineObjective[];
  caves: Cave[];
  trails: MapTrail[];
  areas: MapArea[];
  surfBreaks: MapSurfBreak[];
}

export const EMPTY_MAP_CELL_POINTS: MapCellPoints = {
  spots: [],
  ferrata: [],
  alpine: [],
  caves: [],
  trails: [],
  areas: [],
  surfBreaks: [],
};

interface CellFile {
  v: 1;
  s?: SpotCellRow[];
  f?: RouteCellRow[];
  a?: RouteCellRow[];
  c?: CaveCellRow[];
  t?: TrailCellRow[];
  g?: AreaCellRow[];
  w?: SurfCellRow[];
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
        counts: Record<
          string,
          [number, number, number, number, number, number]
        >;
        shapeCell?: number;
        shapeColumns?: number;
        shapeRows?: number;
        shapes?: Record<string, [number, number]>;
      };
      const counts = new Map<string, CellCounts>();
      for (const [key, row] of Object.entries(raw.counts ?? {})) {
        counts.set(key, {
          spot: row[0] ?? 0,
          ferrata: row[1] ?? 0,
          alpine: row[2] ?? 0,
          cave: row[3] ?? 0,
          biking: row[4] ?? 0,
          surf: row[5] ?? 0,
        });
      }
      const shapes = new Map<string, { trail: number; area: number }>();
      for (const [key, row] of Object.entries(raw.shapes ?? {})) {
        shapes.set(key, { trail: row[0] ?? 0, area: row[1] ?? 0 });
      }
      return {
        cell: raw.cell,
        columns: raw.columns,
        rows: raw.rows,
        counts,
        shapeCell: raw.shapeCell ?? raw.cell,
        shapeColumns: raw.shapeColumns ?? raw.columns,
        shapeRows: raw.shapeRows ?? raw.rows,
        shapes,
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
function keysInBounds(
  bounds: GeoBounds,
  size: number,
  columns: number,
  rows: number,
  ring: number,
): string[] {
  const ranges: [number, number][] =
    bounds.west <= bounds.east
      ? [[bounds.west, bounds.east]]
      : [
          [bounds.west, 180],
          [-180, bounds.east],
        ];
  const keys = new Set<string>();
  const minCy = Math.max(0, Math.floor((bounds.south + 90) / size) - ring);
  const maxCy = Math.min(rows - 1, Math.floor((bounds.north + 90) / size) + ring);
  for (const [west, east] of ranges) {
    const minCx = Math.max(0, Math.floor((west + 180) / size) - ring);
    const maxCx = Math.min(columns - 1, Math.floor((east + 180) / size) + ring);
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        keys.add(`${cx}-${cy}`);
      }
    }
  }
  return [...keys];
}

export function cellsInBounds(
  index: MapCellIndex,
  bounds: GeoBounds,
  ring = 1,
): string[] {
  return keysInBounds(bounds, index.cell, index.columns, index.rows, ring).filter(
    (key) => {
      const counts = index.counts.get(key);
      if (!counts) return false;
      /* Only a cell that holds a point record has a point cell file. A trail
         lives in a shape cell, so a biking count alone is not a point cell. */
      return (
        counts.spot + counts.ferrata + counts.alpine + counts.cave + counts.surf > 0
      );
    },
  );
}

/** The shape cells a view touches: trails and areas live on their own grid. */
export function shapeCellsInBounds(
  index: MapCellIndex,
  bounds: GeoBounds,
  ring = 1,
): string[] {
  return keysInBounds(
    bounds,
    index.shapeCell,
    index.shapeColumns,
    index.shapeRows,
    ring,
  )
    .map((key) => `s-${key}`)
    /* The index names a shape cell with its own prefix, so the lookup asks for
       the same name the build wrote. */
    .filter((key) => index.shapes.has(key));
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

function trailFromCell(row: TrailCellRow): MapTrail {
  const [slug, name, kind, region, lengthKm, line] = row;
  return { slug, name, kind, region, lengthKm, line };
}

function areaFromCell(row: AreaCellRow): MapArea {
  const [slug, name, kind, ring] = row;
  return { slug, name, kind, ring };
}

function surfFromCell(row: SurfCellRow): MapSurfBreak {
  const [slug, name, lat, lon, country, region, breakType] = row;
  return { slug, name, lat, lon, country, region, breakType };
}

function pointsFromFile(file: CellFile): MapCellPoints {
  return {
    spots: (file.s ?? []).map(spotFromCell),
    ferrata: (file.f ?? []).map(ferrataFromCell),
    alpine: (file.a ?? []).map(alpineFromCell),
    caves: (file.c ?? []).map(caveFromCell),
    trails: (file.t ?? []).map(trailFromCell),
    areas: (file.g ?? []).map(areaFromCell),
    surfBreaks: (file.w ?? []).map(surfFromCell),
  };
}

/* A response the server will keep giving: retrying it cannot help. */
function isPermanentStatus(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

class CellFetchError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
    this.name = "CellFetchError";
  }
}

function isPermanentError(error: unknown): boolean {
  return error instanceof CellFetchError && error.permanent;
}

async function fetchCell(key: string): Promise<MapCellPoints> {
  const response = await fetch(`${CELL_ROOT}/${key}.json`);
  if (!response.ok) {
    throw new CellFetchError(
      `The map cell returned HTTP ${response.status}.`,
      isPermanentStatus(response.status),
    );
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
    } catch (error) {
      /* One retry, after a moment, before the page is told. A missing file or
         another permanent refusal is not asked for a second time. */
      if (isPermanentError(error)) throw error;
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

/** The trails and areas of one shape cell. */
export interface MapShapePoints {
  trails: MapTrail[];
  areas: MapArea[];
}

const shapeCache = new Map<string, MapShapePoints>();
const shapeRequests = new Map<string, Promise<MapShapePoints>>();

async function fetchShapeCell(key: string): Promise<MapShapePoints> {
  const response = await fetch(`${CELL_ROOT}/${key}.json`);
  if (!response.ok) {
    throw new CellFetchError(
      `The map shape cell returned HTTP ${response.status}.`,
      isPermanentStatus(response.status),
    );
  }
  const file = (await response.json()) as CellFile;
  return {
    trails: (file.t ?? []).map(trailFromCell),
    areas: (file.g ?? []).map(areaFromCell),
  };
}

/**
 * The shapes of one cell, from memory when loaded, otherwise over the network,
 * with the same one retry a point cell gets.
 */
export function loadShapeCell(key: string): Promise<MapShapePoints> {
  const cached = shapeCache.get(key);
  if (cached) return Promise.resolve(cached);
  const inFlight = shapeRequests.get(key);
  if (inFlight) return inFlight;

  const request = (async () => {
    let shapes: MapShapePoints;
    try {
      shapes = await fetchShapeCell(key);
    } catch (error) {
      if (isPermanentError(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 400));
      shapes = await fetchShapeCell(key);
    }
    shapeCache.set(key, shapes);
    return shapes;
  })();

  shapeRequests.set(key, request);
  request.catch(() => undefined).finally(() => shapeRequests.delete(key));
  return request;
}

/** Drop every cached cell. Used by a test that needs a cold start. */
export function clearMapCellCache(): void {
  shapeCache.clear();
  shapeRequests.clear();
  cellCache.clear();
  cellRequests.clear();
  indexPromise = null;
}

/**
 * Join the loaded cells into the lists the globe draws.
 *
 * A trail and an area are keyed by slug: a line that runs across several cells
 * is one shape in one cell, and a repeat is dropped, so it is drawn once.
 */
export function mergeCells(
  cells: Iterable<MapCellPoints>,
): MapCellPoints {
  const merged: MapCellPoints = {
    spots: [],
    ferrata: [],
    alpine: [],
    caves: [],
    trails: [],
    areas: [],
    surfBreaks: [],
  };
  const trails = new Map<string, MapTrail>();
  const areas = new Map<string, MapArea>();
  const surfBreaks = new Map<string, MapSurfBreak>();
  for (const cell of cells) {
    merged.spots.push(...cell.spots);
    merged.ferrata.push(...cell.ferrata);
    merged.alpine.push(...cell.alpine);
    merged.caves.push(...cell.caves);
    for (const trail of cell.trails ?? []) trails.set(trail.slug, trail);
    for (const area of cell.areas ?? []) areas.set(area.slug, area);
    for (const surf of cell.surfBreaks ?? []) surfBreaks.set(surf.slug, surf);
  }
  merged.trails = [...trails.values()];
  merged.areas = [...areas.values()];
  merged.surfBreaks = [...surfBreaks.values()];
  return merged;
}
