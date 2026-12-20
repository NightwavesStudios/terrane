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

/** Six degrees a side: "a tile of a few degrees", 237 cells in all. */
export const MAP_CELL_DEGREES = 6;

/** Columns and rows of the whole world at this cell size. */
export const MAP_CELL_COLUMNS = 360 / MAP_CELL_DEGREES;
export const MAP_CELL_ROWS = 180 / MAP_CELL_DEGREES;

/**
 * Shapes use a finer grid than pins: one degree a side.
 *
 * A line carries every coordinate it has, so one coarse cell would hold all
 * the trails of a whole riding region. A reader who zooms to one trail should
 * not download the trails of three other states.
 */
export const SHAPE_CELL_DEGREES = 1;
export const SHAPE_CELL_COLUMNS = 360 / SHAPE_CELL_DEGREES;
export const SHAPE_CELL_ROWS = 180 / SHAPE_CELL_DEGREES;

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

/**
 * One trail: slug, name, kind, region, length in km, and its whole line.
 *
 * A trail is a line, so it is one row with every coordinate. It goes in one
 * cell only, the cell that holds its middle vertex, so a line that runs across
 * several cells is drawn once and never twice.
 */
export type TrailCellRow = [
  slug: string,
  name: string,
  kind: string,
  region: string,
  lengthKm: number,
  line: [number, number][],
];

/** One area: slug, name, kind, and the closed ring of its real boundary. */
export type AreaCellRow = [
  slug: string,
  name: string,
  kind: string,
  ring: [number, number][],
];

/** One surf break: slug, name, point, country, region, break type. */
export type SurfCellRow = [
  slug: string,
  name: string,
  lat: number,
  lon: number,
  country: string,
  region: string,
  breakType: string,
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
  t?: TrailCellRow[];
  g?: AreaCellRow[];
  w?: SurfCellRow[];
}

/** `[spots, ferrata, alpine, caves, biking, surf]` for one cell. */
export type CellCountRow = [number, number, number, number, number, number];

export interface MapCellIndexFile {
  v: 1;
  cell: number;
  columns: number;
  rows: number;
  counts: Record<string, CellCountRow>;
  shapeCell: number;
  shapeColumns: number;
  shapeRows: number;
  /** `[trails, areas]` per shape cell. */
  shapes: Record<string, [number, number]>;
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

/** A shape cell is its own file, so its name says so. */
export function shapeKeyFor(lat: number, lon: number): string {
  return `s-${cellKeyFor(lat, lon, SHAPE_CELL_DEGREES)}`;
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

/**
 * Every published surf break that owns a real takeoff point.
 *
 * A break is a point, not a stretch of coast, so it goes in the point cells
 * with the other placed records. A record with no usable coordinate is left
 * out of the map and keeps its own page.
 */
async function surfBreakPoints(): Promise<SurfCellRow[]> {
  const catalog = await readJson<{
    breaks?: (Record<string, unknown> & {
      published?: boolean;
      coordinates?: { lat: number; lon: number } | null;
    })[];
  }>("data/surfing/breaks.json");
  const rows: SurfCellRow[] = [];
  for (const entry of catalog?.breaks ?? []) {
    if (entry.published !== true || !entry.coordinates) continue;
    const lat = entry.coordinates.lat;
    const lon = entry.coordinates.lon;
    if (!placed(lat, lon)) continue;
    rows.push([
      String(entry.slug),
      String(entry.name),
      lat,
      lon,
      String(entry.country ?? ""),
      String(entry.region ?? ""),
      String(entry.breakType ?? ""),
    ]);
  }
  return rows;
}

interface TrailRecord {
  id?: string;
  slug?: string;
  name?: string;
  kind?: string;
  region?: string;
  lengthKm?: number;
  accessKind?: string;
}

/** One geometry file per region: one line per trail id, and any area outline. */
interface TrailGeometry {
  lines?: Record<string, [number, number][]>;
  areas?: Record<
    string,
    { name?: string; kind?: string; ring?: [number, number][] }
  >;
}

/**
 * Every published trail that carries a real line.
 *
 * A trail with no line is not placed at a start point: a pin would claim the
 * trail is a place. It is left out, and the trail page is the way to it.
 */
async function trailLines(): Promise<{ row: TrailCellRow }[]> {
  const directory = path.join(ROOT, "data", "biking", "geometry");
  if (!existsSync(directory)) return [];
  const index = await readJson<{
    regions?: { regionId: string; file: string; trails?: number }[];
  }>("data/biking/trails/index.json");
  if (!index) return [];
  const trails: TrailRecord[] = [];
  const lineById = new Map<string, [number, number][]>();
  for (const region of index.regions ?? []) {
    if (!region.trails) continue;
    const shard = await readJson<{ trails?: TrailRecord[] }>(
      `data/biking/trails/${region.file}`,
    );
    trails.push(...(shard?.trails ?? []));
    const geometry = await readJson<TrailGeometry>(
      `data/biking/geometry/${region.regionId}.json`,
    );
    for (const [id, line] of Object.entries(geometry?.lines ?? {})) {
      if (!Array.isArray(line) || line.length < 2) continue;
      lineById.set(id, line);
    }
  }
  trails.sort(
    (left, right) =>
      Number(right.accessKind === "official") -
        Number(left.accessKind === "official") ||
      String(left.name ?? "").localeCompare(String(right.name ?? "")),
  );
  const rows: { row: TrailCellRow }[] = [];
  let unlined = 0;
  for (const trail of trails) {
    if (!trail.slug) continue;
    /* The geometry is keyed by the record id, which carries its region. */
    const line = lineById.get(trail.id ?? trail.slug);
    if (!line) {
      /* A trail with no line gets no pin: a pin would claim it is a place. */
      unlined += 1;
      continue;
    }
    const clean = line.filter(([lon, lat]) => placed(lat, lon));
    if (clean.length < 2) {
      unlined += 1;
      continue;
    }
    rows.push({
      row: [
        trail.slug,
        trail.name ?? trail.slug,
        trail.kind ?? "trail",
        trail.region ?? "",
        trail.lengthKm ?? 0,
        clean,
      ],
    });
  }
  if (unlined > 0) {
    console.log(`map cells: ${unlined} trails have no line and are not drawn`);
  }
  return rows;
}

/**
 * Area outlines, where the data holds a real boundary. A riding area with no
 * boundary is left out: a radius around a point is not an area.
 */
async function areaOutlines(): Promise<AreaCellRow[]> {
  const directory = path.join(ROOT, "data", "biking", "geometry");
  if (!existsSync(directory)) return [];
  const rows: AreaCellRow[] = [];
  for (const file of await readdir(directory)) {
    if (!file.endsWith(".json")) continue;
    const geometry = await readJson<TrailGeometry>(`data/biking/geometry/${file}`);
    for (const [slug, area] of Object.entries(geometry?.areas ?? {})) {
      const ring = (area.ring ?? []).filter(([lon, lat]) => placed(lat, lon));
      if (ring.length < 3) continue;
      rows.push([slug, area.name ?? slug, area.kind ?? "riding-area", ring]);
    }
  }
  return rows;
}

/**
 * Build the index and every cell file.
 *
 * One file per cell that holds at least one point, so a cell with no point is
 * not a request. The index is the only file the map reads before it draws.
 */
export async function buildMapCells(): Promise<MapCellArtifacts> {
  const [spots, ferrata, alpine, caves, surfBreaks, trailRows] = await Promise.all([
    climbingPoints(),
    ferrataPoints(),
    alpinePoints(),
    cavePoints(),
    surfBreakPoints(),
    trailLines(),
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
  const bump = (key: string, index: 0 | 1 | 2 | 3 | 4 | 5) => {
    const row = counts.get(key) ?? [0, 0, 0, 0, 0, 0];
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

  /* A surf break is one point at its takeoff, in the same cells as the other
     placed records, so the map loads it the same way. */
  for (const surf of surfBreaks) {
    const key = cellKeyFor(surf[2], surf[3]);
    (rowFor(key).w ??= []).push(surf);
    bump(key, 5);
  }

  /* Shapes live in their own finer files, one file per shape cell. */
  const shapeFiles = new Map<string, MapCellFile>();
  const shapeRow = (key: string): MapCellFile => {
    const existing = shapeFiles.get(key);
    if (existing) return existing;
    const created: MapCellFile = { v: 1 };
    shapeFiles.set(key, created);
    return created;
  };
  const shapeCounts = new Map<string, [number, number]>();
  const bumpShape = (key: string, index: 0 | 1) => {
    const row = shapeCounts.get(key) ?? [0, 0];
    row[index] += 1;
    shapeCounts.set(key, row);
  };

  for (const { row } of trailRows) {
    const line = row[5];
    /* One file per line: the file of its middle vertex, so a line that crosses
       several shape cells is drawn once and never cut. A trail belongs only to
       its shape cell: it is a line, not a point, so it does not add a point cell
       to the index. An index cell with no file behind it would be requested and
       fail. */
    const [lon, lat] = line[Math.floor(line.length / 2)];
    const key = shapeKeyFor(lat, lon);
    (shapeRow(key).t ??= []).push(row);
    bumpShape(key, 0);
  }

  const areas = await areaOutlines();
  for (const row of areas) {
    const ring = row[3];
    const [lon, lat] = ring[0];
    const key = shapeKeyFor(lat, lon);
    (shapeRow(key).g ??= []).push(row);
    bumpShape(key, 1);
  }

  const index: MapCellIndexFile = {
    v: 1,
    cell: MAP_CELL_DEGREES,
    columns: MAP_CELL_COLUMNS,
    rows: MAP_CELL_ROWS,
    counts: Object.fromEntries(
      [...counts.entries()].sort(([left], [right]) => left.localeCompare(right)),
    ),
    shapeCell: SHAPE_CELL_DEGREES,
    shapeColumns: SHAPE_CELL_COLUMNS,
    shapeRows: SHAPE_CELL_ROWS,
    shapes: Object.fromEntries(
      [...shapeCounts.entries()].sort(([left], [right]) => left.localeCompare(right)),
    ),
  };
  const indexJson = JSON.stringify(index);

  return {
    index: indexJson,
    cells: [
      ...[...files.entries()].map(([key, file]) => ({
        name: `${key}.json`,
        json: JSON.stringify(file),
      })),
      ...[...shapeFiles.entries()].map(([key, file]) => ({
        name: `${key}.json`,
        json: JSON.stringify(file),
      })),
    ].sort((left, right) => left.name.localeCompare(right.name)),
    totals: {
      points:
        spots.length +
        ferrata.length +
        alpine.length +
        caves.length +
        surfBreaks.length +
        trailRows.length,
      cells: files.size,
      indexBytes: indexJson.length,
    },
  };
}
