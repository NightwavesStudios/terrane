/**
 * The map's spatial index and one file per cell.
 *
 * The globe used to load all 32 catalogue shards (3.3 MB compressed, 54,396
 * rows) before it could draw one point. It draws only the rows that own a map
 * point with a usable coordinate, so this module projects those rows once, at
 * build time, into:
 *
 *   data/map-cells/index.json   a coarse grid of six degrees: the number of
 *                               points in every cell, in one small file
 *   data/map-cells/<cx>-<cy>.json   the points of one cell
 *
 * The map loads the index first, then the cells in view (and one ring around
 * them), so it can draw counts before any detail arrives and never fetches a
 * cell twice.
 *
 * Nothing here decides what is published: the climbing rows pass the same
 * shard gate and the same `climbingSpotFromRow` rule as the app, and via
 * ferrata, alpine and cave rows pass the same item rules as their loaders. A
 * row that the app would not draw is not in the index and not in a cell.
 * Mountain-biking trails are counted in the index so the grid already covers
 * them; the map has no biking layer, so their points are not put in a cell yet.
 */
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import {
  climbingSpotFromRow,
  type ClimbingSpot,
} from "../src/lib/climbingSpots";
import {
  alpineObjectiveFromItem,
  ferrataRouteFromItem,
} from "../src/lib/catalogueRows";

const ROOT = process.cwd();

/** Six degrees a side: "a tile of a few degrees", 163 cells in all. */
export const MAP_CELL_DEGREES = 6;

/** Columns and rows of the whole world at this cell size. */
export const MAP_CELL_COLUMNS = 360 / MAP_CELL_DEGREES;
export const MAP_CELL_ROWS = 180 / MAP_CELL_DEGREES;

/**
 * One climbing point: slug, name, point, kind, where it is, its verification
 * and its recorded styles. The order is the decoder's order.
 */
export type SpotCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  kindCode: "a" | "c" | "b",
  country: string,
  region: string,
  verified: 0 | 1,
  disciplines: [id: string, count: number][],
];

/** One via ferrata route: slug, name, point, verification. */
export type FerrataCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  verified: 0 | 1,
];

/** One alpine objective: slug, name, point, verification. */
export type AlpineCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  verified: 0 | 1,
];

/** One cave: slug, name, point, verification, tabs, country, region, operator. */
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

export interface MapCellFile {
  v: 1;
  s?: SpotCellRow[];
  f?: FerrataCellRow[];
  a?: AlpineCellRow[];
  c?: CaveCellRow[];
}

/** `[spots, ferrata, alpine, caves, biking]` for one cell. */
export type CellCountRow = [number, number, number, number, number];

export interface MapCellIndexFile {
  v: 1;
  cell: number;
  columns: number;
  rows: number;
  counts: Record<string, CellCountRow>;
}

export interface MapCellArtifacts {
  index: string;
  cells: { name: string; json: string }[];
  totals: { points: number; cells: number; indexBytes: number };
}

const KIND_CODE: Record<ClimbingSpot["kind"], "a" | "c" | "b"> = {
  area: "a",
  crag: "c",
  boulder_area: "b",
};

/** The cell key for a point, as `cx-cy`. */
export function cellKeyFor(lat: number, lon: number, size = MAP_CELL_DEGREES): string {
  const cx = Math.floor((lon + 180) / size);
  const cy = Math.floor((lat + 90) / size);
  return `${cx}-${cy}`;
}

function placed(lat: number | null, lon: number | null): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !(lat === 0 && lon === 0)
  );
}

/** Every published climbing row that owns a map point and a real coordinate. */
async function climbingPoints(): Promise<ClimbingSpot[]> {
  const directory = path.join(ROOT, "data", "climbing-spots");
  const files = (await readdir(directory)).filter((file) => /^\d+\.json$/.test(file));
  const points: ClimbingSpot[] = [];
  for (const file of files) {
    const raw = await readFile(path.join(directory, file), "utf8");
    const rows = JSON.parse(raw) as Parameters<typeof climbingSpotFromRow>[0][];
    for (const row of rows) {
      /* The build's own gate: a suppressed row never ships. */
      if (row[10] === 0) continue;
      const spot = climbingSpotFromRow(row);
      if (!spot.mapPoint) continue;
      if (!placed(spot.lat, spot.lon)) continue;
      /* A whole-degree point is a regional default, not a surveyed place; the
         globe does not place it (see `buildSpotFeatures`). */
      if (spot.coordinateQuality !== "mapped") continue;
      points.push(spot);
    }
  }
  return points;
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path.join(ROOT, file), "utf8")) as T;
  } catch {
    return null;
  }
}

interface ShardCatalog {
  shards: Record<string, string>;
}

interface FerrataShard {
  items?: Record<string, Record<string, unknown>>;
}

interface AlpineShard {
  items?: Record<string, Record<string, unknown>>;
}

async function ferrataPoints(): Promise<[string, string, number, number, 0 | 1][]> {
  const catalog = await readJson<ShardCatalog>("src/data/ferrata/catalog.json");
  const points: [string, string, number, number, 0 | 1][] = [];
  for (const shardPath of Object.values(catalog?.shards ?? {})) {
    const shard = await readJson<FerrataShard>(`src/data/ferrata/${shardPath}`);
    for (const [slug, item] of Object.entries(shard?.items ?? {})) {
      const route = ferrataRouteFromItem(slug, item);
      if (!route || !placed(route.lat, route.lon)) continue;
      points.push([
        route.slug,
        route.name,
        route.lat,
        route.lon,
        route.verification === "verified" ? 1 : 0,
      ]);
    }
  }
  return points;
}

async function alpinePoints(): Promise<[string, string, number, number, 0 | 1][]> {
  const catalog = await readJson<ShardCatalog>("src/data/alpine/catalog.json");
  const points: [string, string, number, number, 0 | 1][] = [];
  for (const shardPath of Object.values(catalog?.shards ?? {})) {
    const shard = await readJson<AlpineShard>(`src/data/alpine/${shardPath}`);
    for (const [slug, item] of Object.entries(shard?.items ?? {})) {
      const objective = alpineObjectiveFromItem(slug, item);
      if (!objective || !placed(objective.lat, objective.lon)) continue;
      points.push([objective.slug, objective.name, objective.lat, objective.lon, 0]);
    }
  }
  return points;
}

async function cavePoints(): Promise<
  [string, string, number, number, 0 | 1, string, string, string, string][]
> {
  const catalog = await readJson<{
    caves?: (Record<string, unknown> & {
      published?: boolean;
      coordinates?: { lat: number; lon: number } | null;
    })[];
  }>("data/caving/caves.json");
  const points: [string, string, number, number, 0 | 1, string, string, string, string][] = [];
  for (const cave of catalog?.caves ?? []) {
    if (cave.published !== true || !cave.coordinates) continue;
    const lat = cave.coordinates.lat;
    const lon = cave.coordinates.lon;
    if (!placed(lat, lon)) continue;
    points.push([
      String(cave.slug),
      String(cave.name),
      lat,
      lon,
      cave.verification === "VERIFIED" ? 1 : 0,
      Array.isArray(cave.activities) ? (cave.activities as string[]).join(" ") : "",
      String(cave.country ?? ""),
      String(cave.region ?? ""),
      String(cave.operator ?? ""),
    ]);
  }
  return points;
}

/** Biking start points, counted in the index only: no biking layer is drawn. */
async function bikingPoints(): Promise<[number, number][]> {
  if (!existsSync(path.join(ROOT, "data", "biking", "trails.json"))) return [];
  const catalog = await readJson<{
    trails?: { start?: { lat: number; lon: number } }[];
  }>("data/biking/trails.json");
  const points: [number, number][] = [];
  for (const trail of catalog?.trails ?? []) {
    const lat = trail.start?.lat;
    const lon = trail.start?.lon;
    if (!placed(lat ?? null, lon ?? null)) continue;
    points.push([lat as number, lon as number]);
  }
  return points;
}

/**
 * Build the index and every cell file.
 *
 * One file per cell that holds at least one point, so a cell with no point is
 * not a request. The index is the only file the map reads before it draws.
 */
export async function buildMapCells(): Promise<MapCellArtifacts> {
  const [spots, ferrata, alpine, caves, biking] = await Promise.all([
    climbingPoints(),
    ferrataPoints(),
    alpinePoints(),
    cavePoints(),
    bikingPoints(),
  ]);

  const counts = new Map<string, CellCountRow>();
  const files = new Map<string, MapCellFile>();
  const rowFor = (key: string): MapCellFile => {
    const existing = files.get(key);
    if (existing) return existing;
    const created: MapCellFile = { v: 1 };
    files.set(key, created);
    return created;
  };
  const bump = (key: string, index: 0 | 1 | 2 | 3 | 4) => {
    const row = counts.get(key) ?? [0, 0, 0, 0, 0];
    row[index] += 1;
    counts.set(key, row);
  };

  for (const spot of spots) {
    const key = cellKeyFor(spot.lat as number, spot.lon as number);
    (rowFor(key).s ??= []).push([
      spot.slug,
      spot.name,
      spot.lat as number,
      spot.lon as number,
      KIND_CODE[spot.kind],
      spot.country,
      spot.region,
      spot.doabilityVerified ? 1 : 0,
      spot.disciplines.map((discipline) => [discipline.id, discipline.count]),
    ]);
    bump(key, 0);
  }

  for (const [slug, name, lat, lon, verified] of ferrata) {
    const key = cellKeyFor(lat, lon);
    (rowFor(key).f ??= []).push([slug, name, lat, lon, verified]);
    bump(key, 1);
  }

  for (const [slug, name, lat, lon, verified] of alpine) {
    const key = cellKeyFor(lat, lon);
    (rowFor(key).a ??= []).push([slug, name, lat, lon, verified]);
    bump(key, 2);
  }

  for (const cave of caves) {
    const key = cellKeyFor(cave[2], cave[3]);
    (rowFor(key).c ??= []).push(cave);
    bump(key, 3);
  }

  for (const [lat, lon] of biking) {
    bump(cellKeyFor(lat, lon), 4);
  }

  const index: MapCellIndexFile = {
    v: 1,
    cell: MAP_CELL_DEGREES,
    columns: MAP_CELL_COLUMNS,
    rows: MAP_CELL_ROWS,
    counts: Object.fromEntries(
      [...counts.entries()].sort(([left], [right]) => left.localeCompare(right)),
    ),
  };
  const indexJson = JSON.stringify(index);

  return {
    index: indexJson,
    cells: [...files.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, file]) => ({ name: `${key}.json`, json: JSON.stringify(file) })),
    totals: {
      points: spots.length + ferrata.length + alpine.length + caves.length + biking.length,
      cells: files.size,
      indexBytes: indexJson.length,
    },
  };
}
