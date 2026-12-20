import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  EMPTY_MAP_CELL_POINTS,
  cellBounds,
  cellsInBounds,
  loadMapCell,
  loadMapCellIndex,
  loadShapeCell,
  mergeCells,
  shapeCellsInBounds,
  type CellCounts,
  type GeoBounds,
  type MapCellIndex,
  type MapCellPoints,
  type MapShapePoints,
} from "../lib/mapCells";

/**
 * The globe's data source: a grid index, then one cell at a time.
 *
 * The hook holds the map's last view, works out which cells it touches (plus
 * one ring around them) and asks for the ones that are not loaded yet. A cell
 * that has loaded is never fetched again and never dropped, so zooming in
 * keeps every place already on screen. Arrivals are merged at most a few times
 * a second, so a burst of cells cannot make the map rebuild its markers on
 * every file.
 */

/** How many cell files are in flight at once. */
const CONCURRENCY = 6;
/** Shape files carry whole trail lines, so only a few load at once. */
const SHAPE_CONCURRENCY = 3;
/** A pan settles before the hook asks for new cells. */
const VIEW_DELAY = 150;
/** Merged arrivals are published at most this often. */
const FLUSH_DELAY = 200;
/**
 * A cell is worth its own file only when it covers this many screen pixels.
 * Below that its places would all share a marker, so the index count is the
 * honest thing to draw.
 */
const CELL_MIN_PIXELS = 48;
/** The cells nearest the view centre always load, so a landing view has detail. */
const NEAREST_CELLS = 8;
/** No view asks for more than this many cells at once. */
const CELL_LIMIT = 48;
/** A shape cell smaller than this on screen is not worth a whole line file. */
const SHAPE_MIN_PIXELS = 24;

export interface MapCellCount {
  key: string;
  lon: number;
  lat: number;
  counts: CellCounts;
}

export interface MapCellSource {
  index: MapCellIndex | null;
  points: MapCellPoints;
  /** The cells whose places are on screen. */
  loaded: ReadonlySet<string>;
  /** Cells in view whose places have not arrived yet. */
  waiting: readonly MapCellCount[];
  error: string;
  retry: () => void;
  onView: (bounds: GeoBounds, zoom: number) => void;
}

function distanceTo(
  key: string,
  size: number,
  lon: number,
  lat: number,
): number {
  const bounds = cellBounds(key, size);
  if (!bounds) return Number.POSITIVE_INFINITY;
  const dx = (bounds.west + bounds.east) / 2 - lon;
  const dy = (bounds.south + bounds.north) / 2 - lat;
  return dx * dx + dy * dy;
}

export interface MapCellSourceOptions {
  /**
   * Whether a category draws trails and areas. A category that is switched off
   * asks for no shape cell, so its lines never download.
   */
  shapes?: boolean;
}

export function useMapCellSource(
  options: MapCellSourceOptions = {},
): MapCellSource {
  const [index, setIndex] = useState<MapCellIndex | null>(null);
  const [points, setPoints] = useState<MapCellPoints>(EMPTY_MAP_CELL_POINTS);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(
    () => new Set<string>(),
  );
  const [viewCells, setViewCells] = useState<readonly string[]>([]);
  const [zoom, setZoom] = useState(0);
  const [error, setError] = useState("");

  const cells = useRef(new Map<string, MapCellPoints>());
  const pending = useRef(new Set<string>());
  /* A cell that failed twice is not asked for again on its own: the page
     says so in one line, and only its Try again button asks once more. */
  const failed = useRef(new Set<string>());
  /* Trails and areas live on their own finer grid, loaded the same way. */
  const shapes = useRef(new Map<string, MapShapePoints>());
  const pendingShapes = useRef(new Set<string>());
  const failedShapes = useRef(new Set<string>());
  /* Arrivals are published only for the side that changed, so a new point cell
     never replaces the trail list and a new trail cell never rebuilds the
     place features. */
  const cellsDirty = useRef(false);
  const shapesDirty = useRef(false);
  const trailCache = useRef<{
    trails: MapCellPoints["trails"];
    areas: MapCellPoints["areas"];
  }>({ trails: [], areas: [] });
  const grid = useRef<MapCellIndex | null>(null);
  /* Read by `pump`, so a switched-off shape category stops its own downloads. */
  const shapesWanted = useRef(options.shapes ?? true);
  const view = useRef<{ bounds: GeoBounds; zoom: number } | null>(null);
  const flushTimer = useRef<number | undefined>(undefined);
  const viewTimer = useRef<number | undefined>(undefined);

  const flush = useCallback(() => {
    const pointsChanged = cellsDirty.current;
    const shapesChanged = shapesDirty.current;
    cellsDirty.current = false;
    shapesDirty.current = false;
    if (!pointsChanged && !shapesChanged) return;

    if (shapesChanged) {
      const trails: MapCellPoints["trails"] = [];
      const areas: MapCellPoints["areas"] = [];
      for (const shape of shapes.current.values()) {
        trails.push(...shape.trails);
        areas.push(...shape.areas);
      }
      trailCache.current = { trails, areas };
    }

    const merged = pointsChanged ? mergeCells(cells.current.values()) : null;
    if (merged) setLoaded(new Set(cells.current.keys()));

    setPoints((previous) => {
      const pointPart = merged ?? previous;
      return {
        spots: pointPart.spots,
        ferrata: pointPart.ferrata,
        alpine: pointPart.alpine,
        caves: pointPart.caves,
        surfBreaks: pointPart.surfBreaks,
        trails: trailCache.current.trails,
        areas: trailCache.current.areas,
      };
    });
  }, []);

  const scheduleFlush = useCallback(() => {
    if (flushTimer.current !== undefined) return;
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = undefined;
      flush();
    }, FLUSH_DELAY);
  }, [flush]);

  /**
   * The cells one view asks for.
   *
   * At world zoom a phone sees a hundred cells at once and a cell is six
   * pixels wide: loading them all would be the whole world again, and no
   * place could be told apart. So a cell loads when it is wide enough on
   * screen to show its places apart, and the few nearest the centre always
   * load, so the view the reader lands on has real points on it.
   */
  const wantedCells = useCallback((current: MapCellIndex, bounds: GeoBounds, zoom: number) => {
    const cells = cellsInBounds(current, bounds, 1);
    const lon = (bounds.west + bounds.east) / 2;
    const lat = (bounds.south + bounds.north) / 2;
    cells.sort(
      (left, right) =>
        distanceTo(left, current.cell, lon, lat) -
        distanceTo(right, current.cell, lon, lat),
    );
    const cellPixels = ((current.cell / 360) * 512 * 2 ** zoom);
    const chosen = new Set(cells.slice(0, NEAREST_CELLS));
    if (cellPixels >= CELL_MIN_PIXELS) {
      for (const key of cells) {
        if (chosen.size >= CELL_LIMIT) break;
        chosen.add(key);
      }
    }
    return cells.filter((key) => chosen.has(key));
  }, []);

  /** Ask for every wanted cell that is neither loaded nor in flight. */
  const pump = useCallback(() => {
    const current = grid.current;
    const focus = view.current;
    if (!current || !focus) return;
    const wanted = wantedCells(current, focus.bounds, focus.zoom);
    for (const key of wanted) {
      if (pending.current.size >= CONCURRENCY) return;
      if (
        cells.current.has(key) ||
        pending.current.has(key) ||
        failed.current.has(key)
      ) {
        continue;
      }
      pending.current.add(key);
      loadMapCell(key)
        .then((cell) => {
          cells.current.set(key, cell);
          cellsDirty.current = true;
          scheduleFlush();
        })
        .catch(() => {
          failed.current.add(key);
          setError("Some map points did not load.");
        })
        .finally(() => {
          pending.current.delete(key);
          pump();
        });
    }

    /* The same rule for the shape grid: the cells the view touches, nearest
       first, and no cell is ever asked for twice. A shapes category that is
       off asks for nothing. */
    if (!shapesWanted.current) return;
    const lon = (focus.bounds.west + focus.bounds.east) / 2;
    const lat = (focus.bounds.south + focus.bounds.north) / 2;
    const shapePixels = (current.shapeCell / 360) * 512 * 2 ** focus.zoom;
    /* Only the shape cells the view touches, never a ring around it: a shape
       file holds whole lines and can be several megabytes. */
    const shapeKeys = shapeCellsInBounds(current, focus.bounds, 0).sort(
      (left, right) =>
        distanceTo(left.slice(2), current.shapeCell, lon, lat) -
        distanceTo(right.slice(2), current.shapeCell, lon, lat),
    );
    /* A shape file holds whole lines, so it is worth its bytes only when a
       cell is wide enough on screen for a line to be more than a speck. */
    const chosenShapes = new Set<string>();
    if (shapePixels >= SHAPE_MIN_PIXELS) {
      for (const key of shapeKeys.slice(0, NEAREST_CELLS)) chosenShapes.add(key);
    }
    if (shapePixels >= CELL_MIN_PIXELS) {
      for (const key of shapeKeys) {
        if (chosenShapes.size >= CELL_LIMIT) break;
        chosenShapes.add(key);
      }
    }
    for (const key of shapeKeys) {
      if (!chosenShapes.has(key)) continue;
      if (pendingShapes.current.size >= SHAPE_CONCURRENCY) return;
      if (
        shapes.current.has(key) ||
        pendingShapes.current.has(key) ||
        failedShapes.current.has(key)
      ) {
        continue;
      }
      pendingShapes.current.add(key);
      loadShapeCell(key)
        .then((shape) => {
          shapes.current.set(key, shape);
          shapesDirty.current = true;
          scheduleFlush();
        })
        .catch(() => {
          failedShapes.current.add(key);
          setError("Some map trails did not load.");
        })
        .finally(() => {
          pendingShapes.current.delete(key);
          /* A finished slot asks for the next cell, so one slow or failed file
             cannot leave the rest of the view half loaded. */
          pump();
        });
    }
  }, [scheduleFlush, wantedCells]);

  useEffect(() => {
    let alive = true;
    loadMapCellIndex()
      .then((next) => {
        if (!alive) return;
        grid.current = next;
        setIndex(next);
        const focus = view.current;
        if (focus) {
          setViewCells(cellsInBounds(next, focus.bounds, 1));
          setZoom(focus.zoom);
          pump();
        }
      })
      .catch(() => {
        if (alive) setError("The map data index did not load.");
      });
    return () => {
      alive = false;
    };
  }, [pump, wantedCells]);

  useEffect(
    () => () => {
      if (flushTimer.current !== undefined) window.clearTimeout(flushTimer.current);
      if (viewTimer.current !== undefined) window.clearTimeout(viewTimer.current);
    },
    [],
  );

  const onView = useCallback(
    (bounds: GeoBounds, zoom: number) => {
      view.current = { bounds, zoom };
      setZoom(zoom);
      const current = grid.current;
      if (current) setViewCells(cellsInBounds(current, bounds, 1));
      if (viewTimer.current !== undefined) window.clearTimeout(viewTimer.current);
      viewTimer.current = window.setTimeout(() => {
        viewTimer.current = undefined;
        pump();
      }, VIEW_DELAY);
    },
    [pump, wantedCells],
  );

  /* A category switched on or off changes what the next view asks for, so the
     current view is pumped again at once. */
  useEffect(() => {
    shapesWanted.current = options.shapes ?? true;
    pump();
  }, [options.shapes, pump]);

  const retry = useCallback(() => {
    failed.current.clear();
    failedShapes.current.clear();
    setError("");
    pump();
  }, [pump]);

  /*
   * A count is drawn only where its places are still missing, so a cell's
   * number gives way to its own markers the moment they arrive.
   *
   * One cell is a placeholder only when it is wide enough to read. At world
   * zoom a six-degree cell is a few pixels on a phone, so neighbouring cells
   * share one count: the block is the smallest group of cells that is still
   * wide enough on screen. A loaded cell is left out of its block's total, so
   * the number is always the count of places not yet drawn there.
   */
  const waiting = useMemo(() => {
    const current = grid.current;
    if (!current || viewCells.length === 0) return [] as MapCellCount[];
    const cellPixels = (current.cell / 360) * 512 * 2 ** zoom;
    const group = Math.max(
      1,
      Math.min(16, 2 ** Math.ceil(Math.log2(Math.max(1, CELL_MIN_PIXELS / cellPixels)))),
    );
    const blocks = new Map<string, { counts: CellCounts; lon: number; lat: number; n: number }>();
    for (const key of viewCells) {
      if (cells.current.has(key)) continue;
      const counts = current.counts.get(key);
      const bounds = cellBounds(key, current.cell);
      if (!counts || !bounds) continue;
      const [cx, cy] = key.split("-").map(Number);
      const id = group === 1 ? key : `${Math.floor(cx / group)}-${Math.floor(cy / group)}`;
      const lon = (bounds.west + bounds.east) / 2;
      const lat = (bounds.south + bounds.north) / 2;
      const block = blocks.get(id);
      if (!block) {
        blocks.set(id, { counts: { ...counts }, lon, lat, n: 1 });
        continue;
      }
      block.counts.spot += counts.spot;
      block.counts.ferrata += counts.ferrata;
      block.counts.alpine += counts.alpine;
      block.counts.cave += counts.cave;
      block.counts.biking += counts.biking;
      block.counts.surf += counts.surf;
      block.lon = (block.lon * block.n + lon) / (block.n + 1);
      block.lat = (block.lat * block.n + lat) / (block.n + 1);
      block.n += 1;
    }
    return [...blocks.entries()].map(([key, block]) => ({
      key,
      lon: block.lon,
      lat: block.lat,
      counts: block.counts,
    }));
  }, [index, loaded, viewCells, zoom]);

  return { index, points, loaded, waiting, error, retry, onView };
}
