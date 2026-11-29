/**
 * Zoom that fits the rendered globe comfortably inside the available stage.
 * MapLibre's globe diameter is roughly 161 · 2^zoom CSS pixels.
 */
export function worldZoom(width: number, height: number): number {
  const fit = Math.log2(Math.min(width * 0.9, height * 0.82) / 161);
  return Math.max(0.6, Math.min(2.2, fit));
}

/** A close, readable peak view without taking the camera to street level. */
export function peakFocusZoom(currentZoom: number): number {
  return Math.min(11.2, Math.max(7.8, currentZoom + 1.9));
}

/** A discovery needs a little more context than a single summit marker. */
export function placeFocusZoom(currentZoom: number): number {
  return Math.min(12.2, Math.max(10.2, currentZoom + 1.1));
}

export interface GeoBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

function normalizeLongitude(lon: number): number {
  if (lon >= -180 && lon <= 180) return lon;
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Bounds of a set of [longitude, latitude] points, or null when empty.
 *
 * Longitudes are wrapped before the edges are chosen, then the smallest arc
 * that contains every point is returned. A cluster sitting on the date line
 * therefore gets a two-degree box, not a 358-degree one that would force the
 * camera all the way out to the world.
 */
export function boundsOfPoints(
  points: [number, number][],
): GeoBounds | null {
  if (!points.length) return null;

  const lons = points
    .map(([lon]) => normalizeLongitude(lon))
    .sort((a, b) => a - b);

  let largestGap = 360 - (lons[lons.length - 1] - lons[0]);
  let start = lons[0];
  let wraps = true;
  for (let i = 0; i < lons.length - 1; i += 1) {
    const gap = lons[i + 1] - lons[i];
    if (gap > largestGap) {
      largestGap = gap;
      start = lons[i + 1];
      wraps = false;
    }
  }

  let south = points[0][1];
  let north = points[0][1];
  for (const [, lat] of points) {
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }

  return {
    west: wraps ? lons[0] : start,
    east: wraps ? lons[lons.length - 1] : start + (360 - largestGap),
    south,
    north,
  };
}

export function boundsCenter(bounds: GeoBounds): [number, number] {
  return [
    normalizeLongitude((bounds.west + bounds.east) / 2),
    (bounds.south + bounds.north) / 2,
  ];
}

const MAX_MERCATOR_LAT = 85.051129;
const TILE_SIZE = 512;

function mercatorY(lat: number): number {
  const clamped = Math.max(
    -MAX_MERCATOR_LAT,
    Math.min(MAX_MERCATOR_LAT, lat),
  );
  return Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360));
}

/**
 * The deepest zoom at which a bounding box still fits inside the stage.
 *
 * This is the counterweight to a cluster dive. A dive that lands deeper than
 * this leaves part of the collection off-screen, which is exactly the failure
 * the fixed 10.5–13.5 ramp produced for wide groups.
 */
export function boundsFitZoom(
  bounds: GeoBounds,
  width: number,
  height: number,
  padding = 72,
): number {
  const pad = Math.max(0, Math.min(padding, Math.min(width, height) / 3));
  const availableWidth = Math.max(1, width - pad * 2);
  const availableHeight = Math.max(1, height - pad * 2);
  const lonSpan = Math.max(1e-9, bounds.east - bounds.west);
  const latSpan = Math.max(
    1e-9,
    Math.abs(mercatorY(bounds.north) - mercatorY(bounds.south)),
  );

  const zoomForWidth = Math.log2(
    (availableWidth / TILE_SIZE) * (360 / lonSpan),
  );
  const zoomForHeight = Math.log2(
    (availableHeight / TILE_SIZE) * ((2 * Math.PI) / latSpan),
  );

  return Math.max(0, Math.min(18, Math.min(zoomForWidth, zoomForHeight)));
}

/**
 * Air left between a fitted collection and the camera, in zoom levels.
 *
 * Landing exactly on the fit puts the edge members on the padding line, so
 * the first zoom step pushes them out. Hold back one full zoom step, plus a
 * little for dense groups, capped so a large collection still reads as a
 * collection rather than drifting back out to a region view.
 */
export function collectionHeadroom(memberCount: number): number {
  const counted = 1 + 0.05 * Math.log2(Math.max(1, memberCount));
  return Math.min(1.2, counted);
}

/** The zoom for an area fit, held back by the same one-step headroom. */
export function areaFocusZoom(fitZoom: number, memberCount: number): number {
  return Math.max(0, fitZoom - collectionHeadroom(memberCount));
}

/**
 * A cluster click is a discovery gesture, not a lunge.
 *
 * The original camera flew to the cluster's expansion zoom, which often left
 * the group as another cluster. The later camera always dived to 10.5 or more,
 * which revealed the members but pushed wide groups beyond the viewport. The
 * fit of the actual member bounds is the ceiling; the target is the fit minus
 * one zoom step of headroom, so the whole collection is on screen and the next
 * zoom step still keeps it there. Neither a fixed zoom floor nor an expansion
 * floor is involved: either one puts the edge members back on the frame.
 *
 * The camera always advances a little, so a click is never a no-op, but it can
 * never pass the fit: every member stays inside the padded frame.
 */
export function clusterDiscoveryZoom(
  currentZoom: number,
  fitZoom?: number,
  memberCount = 0,
): number {
  if (fitZoom === undefined) return currentZoom + 0.75;
  const eased = fitZoom - collectionHeadroom(memberCount);
  const target = Math.max(eased, Math.min(fitZoom, currentZoom + 0.4));
  return Math.min(fitZoom, Math.max(0, target));
}

/** Keep a selected peak or place above the mobile preview panel. */
export function peakFocusPadding(width: number): { bottom: number } {
  return { bottom: width <= 700 ? Math.min(340, Math.max(240, width * 0.8)) : 0 };
}
