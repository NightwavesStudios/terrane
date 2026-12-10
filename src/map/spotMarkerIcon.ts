import { SPOT_MARKER_PREFIX, spotMarkerCodeColor } from "../lib/spotMarker";

export { SPOT_MARKER_PREFIX };

/**
 * Split markers for climbing spots.
 *
 * The spot layers are separate clustered GeoJSON sources, and a single-discipline
 * place is still one circle in its discipline colour. A place with more than one
 * discipline cannot be drawn as a circle, so its marker is a small pie image,
 * generated the first time MapLibre asks for that exact share split — the same
 * technique the world-view cluster pies already use. Nothing is pre-rendered:
 * a split that never comes into view never becomes an image, so thousands of
 * points cost no more than the icons actually on screen.
 *
 * The id is `spot-marker-<codes>/<percents>`, for example `spot-marker-bs/96-4`
 * for a bouldering field with a few single-pitch lines.
 */
/** Drawn at 2x so the wedge edges stay crisp on a retina canvas. */
export const SPOT_MARKER_PIXEL_RATIO = 2;

/** The generated image is this many CSS pixels across at icon-size 1. */
const ICON_SIZE = 16;

/** The icon size that draws a marker at `diameter` CSS pixels. */
export function spotMarkerIconSize(diameter: number): number {
  return diameter / ICON_SIZE;
}

function drawMarker(
  context: CanvasRenderingContext2D,
  size: number,
  colors: string[],
  percents: number[],
) {
  const center = size / 2;
  const ring = SPOT_MARKER_PIXEL_RATIO;
  const radius = center - ring / 2;
  const total = percents.reduce((sum, value) => sum + value, 0) || 1;
  let cursor = -Math.PI / 2;

  for (const [index, color] of colors.entries()) {
    const sweep = (Math.PI * 2 * percents[index]) / total;
    context.beginPath();
    context.moveTo(center, center);
    context.arc(center, center, radius, cursor, cursor + sweep);
    context.closePath();
    context.fillStyle = color;
    context.fill();
    cursor += sweep;
  }

  /* One dark ring, so the marker reads on pale rock, snow and water alike. */
  context.beginPath();
  context.arc(center, center, radius, 0, Math.PI * 2);
  context.lineWidth = ring;
  context.strokeStyle = "rgba(5, 7, 12, 0.85)";
  context.stroke();
}

/** A ready-to-add marker image, or null when the id carries no segments. */
export function spotMarkerImage(id: string): ImageData | null {
  if (typeof document === "undefined") return null;
  if (!id.startsWith(SPOT_MARKER_PREFIX)) return null;
  const body = id.slice(SPOT_MARKER_PREFIX.length);
  const slash = body.indexOf("/");
  if (slash < 0) return null;
  const codes = [...body.slice(0, slash)];
  const percents = body.slice(slash + 1).split("-").map(Number);
  if (!codes.length || codes.length !== percents.length) return null;
  if (percents.some((value) => !Number.isFinite(value) || value <= 0)) {
    return null;
  }

  const size = ICON_SIZE * SPOT_MARKER_PIXEL_RATIO;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;

  drawMarker(
    context,
    size,
    codes.map((code) => spotMarkerCodeColor(code)),
    percents,
  );
  return context.getImageData(0, 0, size, size);
}
