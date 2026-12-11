/**
 * Counts for the climbing catalogue the app renders.
 *
 * The total is the layers the globe draws: one marker per crag, plus the via
 * ferrata routes and the alpine objectives.
 */
import alpineCatalog from "../data/alpine/catalog.json";
import ferrataCatalog from "../data/ferrata/catalog.json";

/**
 * The Climbing category is the layers the globe draws, not a raw row count.
 * `CLIMBING_LAYER_COUNTS` is checked against the loaded shards and the built
 * features in `pages/climbingMapPoints.test.ts`, so a change in the gate or the
 * catalogues fails the suite.
 */
export const CLIMBING_LAYER_COUNTS = {
  mapPoints: 9_182,
  ferrata: ferrataCatalog.count,
  alpine: alpineCatalog.count,
} as const;

const CLIMBING_TOTAL =
  CLIMBING_LAYER_COUNTS.mapPoints +
  CLIMBING_LAYER_COUNTS.ferrata +
  CLIMBING_LAYER_COUNTS.alpine;

export const CATALOGUE_COUNTS = {
  climbing: CLIMBING_TOTAL,
  total: CLIMBING_TOTAL,
} as const;
