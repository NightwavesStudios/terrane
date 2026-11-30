import { CLIMB_STYLES, tripStyle } from "../data/climbStyles";
import { getList } from "../data/catalogue";
import { NH48_LIST } from "../data/nh48";
import type { Peak } from "../types/geography";
import type { ClimbStyle, ListProgress, Trip, TripPeak } from "../types/record";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function summitSlugs(trips: Trip[]): Set<string> {
  const slugs = new Set<string>();
  for (const trip of trips) {
    for (const peak of trip.peaks) {
      if (peak.outcome === "summit") slugs.add(peak.slug);
    }
  }
  return slugs;
}

/** A route completes on a send or a repeat; an attempt does not. */
export function completedRouteSlugs(trips: Trip[]): Set<string> {
  const slugs = new Set<string>();
  for (const trip of trips) {
    for (const objective of trip.objectives ?? []) {
      if (objective.outcome === "sent" || objective.outcome === "repeat") {
        slugs.add(objective.slug);
      }
    }
  }
  return slugs;
}

export function listProgress(
  trips: Trip[],
  startedLists: string[],
  listId: string = NH48_LIST.id,
  listPeaks: Peak[] = getList(listId)?.peaks ?? [],
): ListProgress {
  const list = getList(listId);
  const subject = list?.subject ?? "peak";
  const memberSlugs = list?.objectives.length
    ? list.objectives.map((objective) => objective.slug)
    : listPeaks.map((peak) => peak.slug);
  const climbed =
    subject === "route" ? completedRouteSlugs(trips) : summitSlugs(trips);
  const completedSlugs = new Set(
    memberSlugs.filter((slug) => climbed.has(slug)),
  );
  const total = memberSlugs.length;
  const completed = completedSlugs.size;

  return {
    listId,
    total,
    completed,
    remaining: Math.max(total - completed, 0),
    percent: total ? Math.round((completed / total) * 100) : 0,
    completedSlugs,
    started: startedLists.includes(listId),
  };
}

export function isPeakClimbed(trips: Trip[], slug: string): boolean {
  return trips.some((trip) =>
    trip.peaks.some((peak) => peak.slug === slug && peak.outcome === "summit"),
  );
}

export function getPeakTrips(trips: Trip[], slug: string): Trip[] {
  return trips.filter((trip) => trip.peaks.some((peak) => peak.slug === slug));
}

export function tripPeakLabels(peaks: TripPeak[]): string[] {
  return peaks.map((peak) => peak.slug);
}

export function tripPeakNames(trip: Trip, names: Map<string, string>): string {
  const labels = [
    ...trip.peaks.map((peak) => names.get(peak.slug) ?? peak.slug),
    ...(trip.objectives ?? []).map(
      (objective) => names.get(objective.slug) ?? objective.slug,
    ),
    ...(trip.customClimbs ?? []).map((climb) => climb.name),
  ];
  if (labels.length === 0) return "No climbs";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels[0]} + ${labels.length - 1} more`;
}

export function formatTripDate(trip: Pick<Trip, "date" | "precision">): string {
  const [year, month, day] = trip.date.split("-").map(Number);
  if (!year) return "Unknown date";
  if (trip.precision === "year") return String(year);
  if (trip.precision === "month") return `${MONTHS[(month || 1) - 1]} ${year}`;
  const safeMonth = MONTHS[(month || 1) - 1];
  return `${safeMonth} ${day || 1}, ${year}`;
}

export function dateForPrecision(value: string, precision: Trip["precision"]): string {
  if (precision === "year") {
    return `${value.slice(0, 4)}-01-01`;
  }
  if (precision === "month") {
    return `${value.slice(0, 7)}-01`;
  }
  return value.slice(0, 10);
}

export function dateInputForPrecision(
  value: string,
  precision: Trip["precision"],
): string {
  if (precision === "year") return value.slice(0, 4);
  if (precision === "month") return value.slice(0, 7);
  return value.slice(0, 10);
}

export function statsFor(trips: Trip[]) {
  const climbed = summitSlugs(trips);
  const customClimbs = trips.flatMap((trip) => trip.customClimbs ?? []);
  const routeObjectives = trips.flatMap((trip) => trip.objectives ?? []);
  const climbs = trips.reduce(
    (total, trip) =>
      total +
      trip.peaks.length +
      (trip.customClimbs?.length ?? 0) +
      (trip.objectives?.length ?? 0),
    0,
  );
  const attempts = [
    ...trips.flatMap((trip) => trip.peaks),
    ...customClimbs,
    ...routeObjectives,
  ].filter((climb) => climb.outcome === "attempt").length;
  const winter = trips.filter((trip) => {
    const month = Number(trip.date.slice(5, 7));
    return month === 12 || month === 1 || month === 2 || month === 3;
  }).length;
  const daysOut = new Set(trips.map((trip) => trip.date)).size;
  const styles = Object.fromEntries(
    CLIMB_STYLES.map((style) => [style.id, 0]),
  ) as Record<ClimbStyle, number>;
  for (const trip of trips) styles[tripStyle(trip)] += 1;

  return {
    uniquePeaks: climbed.size,
    summits: trips.reduce(
      (total, trip) => total + trip.peaks.filter((peak) => peak.outcome === "summit").length,
      0,
    ),
    climbs,
    trips: trips.length,
    daysOut,
    attempts,
    winterTrips: winter,
    styles,
  };
}
