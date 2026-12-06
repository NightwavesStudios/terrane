import { PEAKS } from "../data/catalogue";
import { VERIFIED_PEAKS } from "./verifiedPeaks";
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

interface AreaIndex {
  areas: PeakArea[];
  bySlug: Map<string, PeakArea>;
  byName: Map<string, PeakArea>;
  membersByName: Map<string, Peak[]>;
}

function buildAreaIndex(peaks: readonly Peak[]): AreaIndex {
  const peaksByName = new Map<string, Peak[]>();
  const pointsByName = new Map<string, [number, number][]>();

  for (const peak of peaks) {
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
  const areas = [...peaksByName.entries()]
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

  return {
    areas,
    bySlug: new Map(areas.map((area) => [area.slug, area])),
    byName: new Map(areas.map((area) => [area.name, area])),
    membersByName: peaksByName,
  };
}

const rawIndex = buildAreaIndex(PEAKS);
const verifiedIndex = buildAreaIndex(VERIFIED_PEAKS);

/** The full source-derived index, used by catalogue tests and data summaries. */
export const PEAK_AREAS: PeakArea[] = rawIndex.areas;

/** The doability-verified index used by every visitor-facing summit surface. */
export const VERIFIED_PEAK_AREAS: PeakArea[] = verifiedIndex.areas;
export const VERIFIED_PEAK_AREA_BY_SLUG = verifiedIndex.bySlug;
export const VERIFIED_PEAK_AREA_BY_NAME = verifiedIndex.byName;

/** Every catalogue peak recorded under an area's range name. */
export function peaksInArea(area: PeakArea): Peak[] {
  return [...(rawIndex.membersByName.get(area.name) ?? [])];
}

/** Every doability-verified peak recorded under an area's range name. */
export function verifiedPeaksInArea(area: PeakArea): Peak[] {
  return [...(verifiedIndex.membersByName.get(area.name) ?? [])];
}

/** The verified area page for a verified peak's range name. */
export function verifiedAreaForPeak(peak: Peak): PeakArea | undefined {
  const name = peak.range?.trim();
  return name ? VERIFIED_PEAK_AREA_BY_NAME.get(name) : undefined;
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

/** Visitor-facing range search; only areas built from verified summits. */
export function matchingVerifiedPeakAreas(
  term: string,
  limit = 4,
): PeakArea[] {
  const query = term.trim().toLowerCase();
  if (!query) return [];
  const matches: PeakArea[] = [];
  for (const area of VERIFIED_PEAK_AREAS) {
    if (!area.name.toLowerCase().includes(query)) continue;
    matches.push(area);
    if (matches.length === limit) break;
  }
  return matches;
}
