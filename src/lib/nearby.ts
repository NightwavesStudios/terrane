import type { CaveSystem } from "./caves";
import { coordinateQualityOf, type ClimbingSpot } from "./climbingSpots";
import { distanceKm } from "./geo";
import type { Peak } from "../types/geography";

/** A point the catalogue can measure straight-line distance from. */
export interface Coordinates {
  lat: number;
  lon: number;
}

export interface Nearby<T> {
  item: T;
  km: number;
}

interface Point {
  lat?: number | null;
  lon?: number | null;
}

function distanceTo(
  location: Coordinates,
  point: Point | null | undefined,
): number | null {
  const lat = point?.lat;
  const lon = point?.lon;
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return distanceKm(location.lat, location.lon, lat, lon);
}

/**
 * The closest matching records, nearest first.
 *
 * Only the best `limit` entries are kept while scanning, so a search across
 * 52,000 spots finds the six nearby crags without sorting the whole catalogue.
 * Records without usable coordinates are skipped rather than guessed at.
 */
export function nearestMatching<T>(
  location: Coordinates | null | undefined,
  items: readonly T[],
  matches: (item: T) => boolean,
  point: (item: T) => Point | null | undefined,
  limit: number,
): Nearby<T>[] {
  if (!location || limit <= 0) return [];
  const best: Nearby<T>[] = [];

  for (const item of items) {
    if (!matches(item)) continue;
    const km = distanceTo(location, point(item));
    if (km === null) continue;
    if (best.length === limit && km >= best[best.length - 1].km) continue;

    let index = best.length;
    while (index > 0 && best[index - 1].km > km) index -= 1;
    best.splice(index, 0, { item, km });
    if (best.length > limit) best.pop();
  }

  return best;
}

/**
 * Reorder a short list by straight-line distance. Records without usable
 * coordinates keep their relative order at the end, and equal distances keep
 * their existing order.
 */
export function sortByDistance<T>(
  location: Coordinates | null | undefined,
  items: readonly T[],
  point: (item: T) => Point | null | undefined,
): T[] {
  if (!location) return [...items];

  return items
    .map((item, index) => ({
      item,
      index,
      km: distanceTo(location, point(item)),
    }))
    .sort((a, b) => {
      const aKm = a.km ?? Number.POSITIVE_INFINITY;
      const bKm = b.km ?? Number.POSITIVE_INFINITY;
      return aKm - bKm || a.index - b.index;
    })
    .map((entry) => entry.item);
}

/** Coordinate accessors for the three catalogue record types. */
export function peakPoint(peak: Peak) {
  return { lat: peak.lat, lon: peak.lon };
}

export function spotPoint(spot: ClimbingSpot) {
  /* A whole-degree source point or 0,0 would put a crag hundreds of kilometres
     from where it is, so it is not a usable distance reference. */
  return coordinateQualityOf(spot.lat, spot.lon) === "mapped"
    ? { lat: spot.lat as number, lon: spot.lon as number }
    : null;
}

export function cavePoint(cave: CaveSystem) {
  return { lat: cave.lat, lon: cave.lon };
}
