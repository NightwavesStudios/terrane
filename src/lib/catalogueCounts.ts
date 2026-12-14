/**
 * Counts for the climbing catalogue the app renders.
 *
 * The total is the layers the globe draws: one marker per crag, plus the via
 * ferrata routes and the alpine objectives.
 */
import alpineCatalog from "../data/alpine/catalog.json";
import { CLIMBING_CATALOGUE_COUNTS } from "../data/climbingCatalogueCounts";
import ferrataCatalog from "../data/ferrata/catalog.json";

/**
 * The Climbing category is the layers the globe draws, not a raw row count.
 *
 * `mapPoints` comes from the generated counts file, which
 * `scripts/climbing/check-spot-counts.mjs` writes from the shards the site
 * publishes. It used to be typed here by hand, so the site showed an old
 * number until someone noticed; `validate:climbing` and
 * `pages/climbingMapPoints.test.ts` both fail when the figure drifts.
 */
export const CLIMBING_LAYER_COUNTS = {
  mapPoints: CLIMBING_CATALOGUE_COUNTS.mapPoints,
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
