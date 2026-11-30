import type {
  ExperienceActivity,
  ExperienceIndexEntry,
} from "../types/experience";
import { distanceKm } from "./geo";

export type DistanceBand = "near" | "local" | "day" | "trip";

export interface ExperienceLocation {
  lat: number;
  lon: number;
}

export interface RankedExperience {
  entry: ExperienceIndexEntry;
  /** Straight-line kilometres. Null when no reader location is available. */
  km: number | null;
  band: DistanceBand | null;
  score: number;
}

export const DISTANCE_BANDS: readonly {
  id: DistanceBand;
  label: string;
  maxKm: number;
}[] = [
  { id: "near", label: "Near you", maxKm: 30 },
  { id: "local", label: "A little further", maxKm: 90 },
  { id: "day", label: "Make a day of it", maxKm: 180 },
  { id: "trip", label: "Worth the trip", maxKm: Number.POSITIVE_INFINITY },
];

export function distanceBand(km: number): DistanceBand {
  if (km < 30) return "near";
  if (km < 90) return "local";
  if (km < 180) return "day";
  return "trip";
}

export function distanceBandLabel(band: DistanceBand): string {
  return DISTANCE_BANDS.find((entry) => entry.id === band)?.label ?? band;
}

export interface RankOptions {
  location?: ExperienceLocation | null;
  activities?: readonly ExperienceActivity[];
  /** Only include experiences within this straight-line distance. */
  radiusKm?: number | null;
  limit?: number;
}

function scoreFor(
  entry: ExperienceIndexEntry,
  km: number | null,
  activityFilter: boolean,
): number {
  const proximity =
    km === null ? 0 : Math.max(0, 45 - Math.min(180, km) * 0.25);
  const activity = activityFilter ? 10 : 0;
  return Math.round((entry.quality + proximity + activity) * 10) / 10;
}

/**
 * Rank published experiences deterministically. There is no popularity input:
 * the score is evidence quality, activity fit and straight-line distance.
 */
export function rankExperiences(
  entries: readonly ExperienceIndexEntry[],
  options: RankOptions = {},
): RankedExperience[] {
  const activities = options.activities ?? [];
  const activitySet = new Set(activities);
  const ranked: RankedExperience[] = [];

  for (const entry of entries) {
    if (activitySet.size && !entry.activities.some((a) => activitySet.has(a))) {
      continue;
    }
    let km: number | null = null;
    if (options.location) {
      km = distanceKm(
        options.location.lat,
        options.location.lon,
        entry.lat,
        entry.lon,
      );
      if (
        typeof options.radiusKm === "number" &&
        Number.isFinite(options.radiusKm) &&
        km > options.radiusKm
      ) {
        continue;
      }
    }
    ranked.push({
      entry,
      km,
      band: km === null ? null : distanceBand(km),
      score: scoreFor(entry, km, activitySet.size > 0),
    });
  }

  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      (a.km ?? Number.POSITIVE_INFINITY) -
        (b.km ?? Number.POSITIVE_INFINITY) ||
      a.entry.name.localeCompare(b.entry.name, "en") ||
      a.entry.id.localeCompare(b.entry.id),
  );

  return typeof options.limit === "number"
    ? ranked.slice(0, Math.max(0, options.limit))
    : ranked;
}

/**
 * Keep the feed varied. The first pass allows at most `maxPerType` of one type;
 * a second pass fills remaining slots rather than leaving the feed short.
 */
export function diversifyExperiences(
  ranked: readonly RankedExperience[],
  limit: number,
  maxPerType = 2,
  fill = true,
): RankedExperience[] {
  if (limit <= 0) return [];
  const picked: RankedExperience[] = [];
  const counts = new Map<string, number>();
  const used = new Set<string>();

  for (const item of ranked) {
    if (picked.length >= limit) break;
    if ((counts.get(item.entry.type) ?? 0) >= maxPerType) continue;
    picked.push(item);
    used.add(item.entry.id);
    counts.set(item.entry.type, (counts.get(item.entry.type) ?? 0) + 1);
  }

  if (fill && picked.length < limit) {
    for (const item of ranked) {
      if (picked.length >= limit) break;
      if (used.has(item.entry.id)) continue;
      picked.push(item);
    }
  }

  return picked;
}

export function rankExperienceSections(
  entries: readonly ExperienceIndexEntry[],
  location: ExperienceLocation,
  activities: readonly ExperienceActivity[] = [],
  perBand = 4,
): { band: DistanceBand; label: string; items: RankedExperience[] }[] {
  const ranked = rankExperiences(entries, { location, activities });
  return DISTANCE_BANDS.map((band) => {
    const bandItems = ranked.filter((item) => item.band === band.id);
    const strict = diversifyExperiences(bandItems, perBand, 2, false);
    /* If an activity band has only one experience type, filling the section is
       more useful than showing two of the same type and leaving empty space.
       When several types exist, keep the strict cap so variety survives. */
    const typeCount = new Set(bandItems.map((item) => item.entry.type)).size;
    const items =
      strict.length < perBand && typeCount === 1
        ? bandItems.slice(0, perBand)
        : strict;
    return { band: band.id, label: band.label, items };
  }).filter((section) => section.items.length > 0);
}
