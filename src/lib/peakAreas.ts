import { PEAKS } from "../data/catalogue";
import type { Peak } from "../types/geography";
import { boundsCenter, boundsOfPoints, type GeoBounds } from "./camera";
import { slugify } from "./slugify";

/**
 * A mountain area named by the catalogue but without a source boundary.
 *
 * The `range` field is part of every peak record (a massif, a hill region or a
 * publisher's section). It is real data, but it is a label, not a surveyed
 * boundary. These groups give a shared label a page and a camera target; the
 * bounds are the extent of member coordinates and nothing more.
 */
export interface PeakArea {
  name: string;
  slug: string;
  /** Every catalogue peak whose source records this range name. */
  count: number;
  /** Members with coordinates, which is what the bounds are built from. */
  mapped: number;
  bounds: GeoBounds;
  center: [number, number];
}

const peaksByName = new Map<string, Peak[]>();
const pointsByName = new Map<string, [number, number][]>();

for (const peak of PEAKS) {
  const name = peak.range?.trim();
  if (!name) continue;

  const members = peaksByName.get(name) ?? [];
  members.push(peak);
  peaksByName.set(name, members);

  if (
    typeof peak.lat !== "number" ||
    typeof peak.lon !== "number" ||
    !Number.isFinite(peak.lat) ||
    !Number.isFinite(peak.lon)
  ) {
    continue;
  }
  const points = pointsByName.get(name) ?? [];
  points.push([peak.lon, peak.lat]);
  pointsByName.set(name, points);
}

/**
 * Areas with one mapped peak are just that peak's location; they are not a
 * useful camera target or a page. Two or more mapped members make the group
 * an area.
 */
export const PEAK_AREAS: PeakArea[] = [...peaksByName.entries()]
  .flatMap(([name, members]): PeakArea[] => {
    const points = pointsByName.get(name) ?? [];
    if (points.length < 2) return [];
    const bounds = boundsOfPoints(points);
    if (!bounds) return [];
    return [
      {
        name,
        slug: slugify(name),
        count: members.length,
        mapped: points.length,
        bounds,
        center: boundsCenter(bounds),
      },
    ];
  })
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

export const PEAK_AREA_BY_SLUG = new Map(
  PEAK_AREAS.map((area) => [area.slug, area]),
);

export const PEAK_AREA_BY_NAME = new Map(
  PEAK_AREAS.map((area) => [area.name, area]),
);

/** Every catalogue peak recorded under an area's range name. */
export function peaksInArea(area: PeakArea): Peak[] {
  return [...(peaksByName.get(area.name) ?? [])];
}

/** The area page for a peak's range name, when that name has one. */
export function areaForPeak(peak: Peak): PeakArea | undefined {
  const name = peak.range?.trim();
  return name ? PEAK_AREA_BY_NAME.get(name) : undefined;
}

/**
 * Some names are publisher section headings (`34B: Lake District E`) rather
 * than range names. They are kept as published; the page labels them.
 */
export function isPublisherSection(name: string): boolean {
  return /^\d+[A-Z]:\s/.test(name);
}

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
