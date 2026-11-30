import { PEAKS } from "../data/catalogue";
import { boundsCenter, boundsOfPoints, type GeoBounds } from "./camera";

/**
 * A mountain area named by the catalogue but without its own page.
 *
 * The `range` field is part of every peak record (a massif, a hill region or a
 * publisher's section). It is real data, but there is no page to open for it.
 * Search uses these groups to fly the globe to the area instead.
 */
export interface PeakArea {
  name: string;
  count: number;
  bounds: GeoBounds;
  center: [number, number];
}

const byName = new Map<string, [number, number][]>();

for (const peak of PEAKS) {
  const name = peak.range?.trim();
  if (
    !name ||
    typeof peak.lat !== "number" ||
    typeof peak.lon !== "number" ||
    !Number.isFinite(peak.lat) ||
    !Number.isFinite(peak.lon)
  ) {
    continue;
  }
  const points = byName.get(name) ?? [];
  points.push([peak.lon, peak.lat]);
  byName.set(name, points);
}

/**
 * Areas with one mapped peak are just that peak's location; they are not a
 * useful camera target. Two or more mapped members make the group an area.
 */
export const PEAK_AREAS: PeakArea[] = [...byName.entries()]
  .filter(([, points]) => points.length >= 2)
  .map(([name, points]) => {
    const bounds = boundsOfPoints(points);
    if (!bounds) return null;
    return {
      name,
      count: points.length,
      bounds,
      center: boundsCenter(bounds),
    };
  })
  .filter((area): area is PeakArea => area !== null)
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

/** Page-less mountain areas whose name matches the query. */
export function matchingPeakAreas(term: string, limit = 4): PeakArea[] {
  const query = term.trim().toLowerCase();
  if (!query) return [];
  const matches: PeakArea[] = [];
  for (const area of PEAK_AREAS) {
    if (!area.name.toLowerCase().includes(query)) continue;
    matches.push(area);
    if (matches.length === limit) break;
  }
  return matches;
}
