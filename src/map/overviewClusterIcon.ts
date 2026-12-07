import { ACTIVITY_GROUP_DEFINITIONS } from "../types/activity";
import {
  OVERVIEW_CATEGORIES,
  type OverviewCategory,
} from "./overviewFeatures";

/**
 * World-view clusters are the one marker that can contain several record
 * colours at once. Instead of collapsing them into a single grey counter, the
 * marker is a pie of exactly the categories inside it, so a glance at the
 * globe says what can be done there.
 *
 * Icons are generated on demand from the cluster's category mask: MapLibre
 * asks the missing-image resolver for `overview-pie-<mask>`, where every bit is
 * one entry in OVERVIEW_CATEGORIES.
 */
export const OVERVIEW_PIE_PREFIX = "overview-pie-";

/** Generated at 2x so the wedge edges stay crisp on a retina canvas. */
export const OVERVIEW_PIE_PIXEL_RATIO = 2;

/** The generated image is this many CSS pixels across. */
const ICON_SIZE = 64;
const SEPARATOR_WIDTH = 2;

/** The icon size that draws the generated pie at `diameter` CSS pixels. */
export function overviewPieIconSize(diameter: number): number {
  return diameter / ICON_SIZE;
}

const CATEGORY_COLORS = Object.fromEntries(
  ACTIVITY_GROUP_DEFINITIONS.map((group) => [group.id, group.color]),
) as Record<string, string>;

CATEGORY_COLORS.peak = "#cfe6d5";
CATEGORY_COLORS.spot = "#e39b73";
CATEGORY_COLORS.cave = "#b9a7e6";

export function overviewCategoryColor(category: OverviewCategory): string {
  return CATEGORY_COLORS[category] ?? "#cfe0e8";
}

/** The categories a cluster mask selects, in mask order. */
export function overviewPieCategories(mask: string): OverviewCategory[] {
  return OVERVIEW_CATEGORIES.filter(
    (_, index) => mask[index] === "1",
  ) as OverviewCategory[];
}

function drawPie(context: CanvasRenderingContext2D, size: number, colors: string[]) {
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

  /* Thin interior spokes keep neighbouring categories distinct without
     drawing a border around the outside of the pie. */
  if (colors.length > 1) {
    context.lineWidth = SEPARATOR_WIDTH;
    context.strokeStyle = "rgba(5, 7, 12, 0.38)";
    context.lineCap = "butt";
    for (let index = 0; index < colors.length; index++) {
      const angle = start + index * slice;
      context.beginPath();
      context.moveTo(center, center);
      context.lineTo(
        center + Math.cos(angle) * (radius - 0.5),
        center + Math.sin(angle) * (radius - 0.5),
      );
      context.stroke();
    }
  }
}

/** A ready-to-add image, or null when the mask names no category. */
export function overviewPieImage(mask: string): ImageData | null {
  if (typeof document === "undefined") return null;
  const categories = overviewPieCategories(mask);
  if (!categories.length) return null;

  const size = ICON_SIZE * OVERVIEW_PIE_PIXEL_RATIO;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;

  drawPie(
    context,
    size,
    categories.map((category) => overviewCategoryColor(category)),
  );
  return context.getImageData(0, 0, size, size);
}
