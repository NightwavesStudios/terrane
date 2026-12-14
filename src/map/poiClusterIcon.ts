import {
  CAVING_MARKER_COLOR,
  CLIMBING_LAYER_COLORS,
  CLIMBING_MARKER_COLOR,
  SURF_MARKER_COLOR,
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

const CATEGORY_COLORS: Record<string, string> = {
  spot: CLIMBING_MARKER_COLOR,
  ferrata: CLIMBING_LAYER_COLORS.ferrata,
  alpine: CLIMBING_LAYER_COLORS.alpine,
  cave: CAVING_MARKER_COLOR,
  surf: SURF_MARKER_COLOR,
};

export function poiCategoryColor(category: PoiCategory): string {
  return CATEGORY_COLORS[category] ?? "#cfe0e8";
}

/** The categories a group mask selects, in mask order. */
export function poiPieCategories(mask: string): PoiCategory[] {
  return POI_CATEGORIES.filter(
    (_, index) => mask[index] === "1",
  ) as PoiCategory[];
}

/**
 * How a count looks: one definition for every circle on the map.
 *
 * A real group gets its number from MapLibre's cluster, and a cell whose
 * places have not arrived yet carries its own copy of the same properties.
 * Both are drawn with the objects below, so a placeholder and a real group are
 * the same circle — same size, same body, same border, same number.
 */
export const POI_COUNT_KEY = "point_count";
export const POI_COUNT_TEXT_KEY = "point_count_abbreviated";

/** The count that decides the circle's size and its number's size. */
const COUNT: unknown = ["get", POI_COUNT_KEY];

/** The disc a count sits on. */
export const POI_COUNT_DISC_PAINT: Record<string, unknown> = {
  "circle-color": "#101820",
  "circle-radius": ["step", COUNT, 10, 10, 14, 50, 18, 200, 23],
  "circle-opacity": 0.95,
};

/** The category pie that is the body of the circle. */
export const POI_COUNT_PIE_LAYOUT: Record<string, unknown> = {
  "icon-image": [
    "concat",
    POI_PIE_PREFIX,
    ...POI_CATEGORIES.map((_, index) => [
      "case",
      [">", ["coalesce", ["get", `c${index}`], 0], 0],
      "1",
      "0",
    ]),
  ],
  "icon-size": [
    "step",
    COUNT,
    poiPieIconSize(19),
    10,
    poiPieIconSize(27),
    50,
    poiPieIconSize(36),
    200,
    poiPieIconSize(45),
  ],
  "icon-allow-overlap": true,
  "icon-ignore-placement": true,
};

/** The number, in the same font and size ramp for every circle. */
export const POI_COUNT_TEXT_LAYOUT: Record<string, unknown> = {
  "text-field": ["get", POI_COUNT_TEXT_KEY],
  "text-font": ["Noto Sans Bold"],
  "text-size": ["step", COUNT, 7.5, 10, 8.5, 50, 9.5, 200, 11],
  "text-allow-overlap": true,
  /* Where two circles touch, the larger one draws its number last, so the big
     count stays readable and the small one gives way. */
  "symbol-sort-key": COUNT,
};

/** The number's colour and the halo that keeps it legible on any ground. */
export const POI_COUNT_TEXT_PAINT: Record<string, unknown> = {
  "text-color": "#05070c",
  "text-halo-color": "rgba(247, 244, 236, 0.65)",
  "text-halo-width": 1.4,
};

/**
 * The number as text, short in the same way a real group's count is short, so
 * a placeholder and a group never show two spellings of the same count.
 */
export function poiCountText(count: number): string {
  if (count < 1000) return String(count);
  const thousands = count / 1000;
  const short = thousands >= 100 ? Math.round(thousands) : Math.round(thousands * 10) / 10;
  return `${short}k`;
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
