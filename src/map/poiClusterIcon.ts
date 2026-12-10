import { ACTIVITY_GROUP_DEFINITIONS } from "../types/activity";
import {
  CLIMBING_LAYER_COLORS,
  CLIMBING_MARKER_COLOR,
} from "../lib/spotMarker";
import { POI_CATEGORIES, type PoiCategory } from "./poiFeatures";

/**
 * Group markers are the one marker that can contain several record colours at
 * once. Instead of collapsing them into a single grey counter, the marker is a
 * pie of exactly the categories inside it, so a glance at the globe says what
 * can be done there. It is the same marker at every zoom: a group is a pie
 * with a number, a single place is a dot.
 *
 * Icons are generated on demand from the cluster's category mask: MapLibre
 * asks the missing-image resolver for `poi-pie-<mask>`, where every bit is one
 * entry in POI_CATEGORIES.
 */
export const POI_PIE_PREFIX = "poi-pie-";

/** Generated at 2x so the wedge edges stay crisp on a retina canvas. */
export const POI_PIE_PIXEL_RATIO = 2;

/** The generated image is this many CSS pixels across. */
const ICON_SIZE = 64;

/** The icon size that draws the generated pie at `diameter` CSS pixels. */
export function poiPieIconSize(diameter: number): number {
  return diameter / ICON_SIZE;
}

const CATEGORY_COLORS = Object.fromEntries(
  ACTIVITY_GROUP_DEFINITIONS.map((group) => [group.id, group.color]),
) as Record<string, string>;

CATEGORY_COLORS.peak = "#cfe6d5";
CATEGORY_COLORS.spot = CLIMBING_MARKER_COLOR;
CATEGORY_COLORS.cave = "#b9a7e6";
CATEGORY_COLORS.ferrata = CLIMBING_LAYER_COLORS.ferrata;
CATEGORY_COLORS.alpine = CLIMBING_LAYER_COLORS.alpine;

export function poiCategoryColor(category: PoiCategory): string {
  return CATEGORY_COLORS[category] ?? "#cfe0e8";
}

/** The categories a group mask selects, in mask order. */
export function poiPieCategories(mask: string): PoiCategory[] {
  return POI_CATEGORIES.filter(
    (_, index) => mask[index] === "1",
  ) as PoiCategory[];
}

function drawPie(
  context: CanvasRenderingContext2D,
  size: number,
  colors: string[],
) {
  const center = size / 2;
  const radius = center;
  const slice = (Math.PI * 2) / colors.length;
  const start = -Math.PI / 2;

  /* The category colours are the infill: the pie is the whole marker, not a
     ring around a pale hub, so every wedge reaches the centre. */
  for (const [index, color] of colors.entries()) {
    const from = start + index * slice;
    const to = from + slice;
    context.beginPath();
    context.moveTo(center, center);
    context.arc(center, center, radius, from, to);
    context.closePath();
    context.fillStyle = color;
    context.fill();
  }
}

/** A ready-to-add image, or null when the mask names no category. */
export function poiPieImage(mask: string): ImageData | null {
  if (typeof document === "undefined") return null;
  const categories = poiPieCategories(mask);
  if (!categories.length) return null;

  const size = ICON_SIZE * POI_PIE_PIXEL_RATIO;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;

  drawPie(
    context,
    size,
    categories.map((category) => poiCategoryColor(category)),
  );
  return context.getImageData(0, 0, size, size);
}
