import type { ActivityId } from "../types/activity";
import type { Peak, PeakActivityId } from "../types/geography";

/**
 * What a published peak record stands for.
 *
 * A summit is a place, not an activity. The catalogue publishes a peak only
 * when a source states what a person does there:
 *
 * - a source-stated standard route (`hike`, `scramble`, `mountaineering`), or
 * - membership in a publisher ascent list, which defines the summit as a
 *   peak-bagging objective even though it says nothing about the route.
 *
 * A bare Wikidata summit with neither is an identity record, not a POI, and
 * stays out of the published layer.
 */
export interface PeakActivityOption {
  id: PeakActivityId;
  label: string;
  summary: string;
}

export const PEAK_ACTIVITY_OPTIONS: PeakActivityOption[] = [
  {
    id: "hike",
    label: "Hike",
    summary: "A source states a walked route, track or trail to the summit.",
  },
  {
    id: "scramble",
    label: "Scramble",
    summary: "A source states hands-on rock, easy steps or a short rope.",
  },
  {
    id: "mountaineering",
    label: "Mountaineering",
    summary: "A source states snow, ice, glacier or technical alpine ground.",
  },
  {
    id: "peak-bagging",
    label: "Peak bagging",
    summary:
      "A publisher ascent list defines the summit as an objective; the route character is not recorded.",
  },
];

/** The activity-place discipline a published peak is counted under. */
export const PEAK_ACTIVITY_DISCIPLINE: Record<PeakActivityId, ActivityId> = {
  hike: "hiking",
  scramble: "scrambling",
  mountaineering: "mountaineering",
  "peak-bagging": "peak-bagging",
};

/** The peak activity a mountains-and-trails discipline can contain. */
export const PEAK_DISCIPLINE_ACTIVITY: Partial<
  Record<ActivityId, PeakActivityId>
> = {
  hiking: "hike",
  scrambling: "scramble",
  mountaineering: "mountaineering",
  "peak-bagging": "peak-bagging",
};

const PEAK_ACTIVITY_LABELS = new Map(
  PEAK_ACTIVITY_OPTIONS.map((option) => [option.id, option.label]),
);

/**
 * The activity a peak record can support.
 *
 * A source-stated route is stronger evidence than list membership, so it wins
 * when both exist. A record with neither returns null; callers must not invent
 * an activity for it.
 */
export function peakActivityId(
  peak: Pick<Peak, "ascent" | "listIds">,
): PeakActivityId | null {
  if (peak.ascent) return peak.ascent;
  if (peak.listIds && peak.listIds.length > 0) return "peak-bagging";
  return null;
}

export function peakActivityLabel(
  activity: PeakActivityId | null | undefined,
): string {
  return activity ? (PEAK_ACTIVITY_LABELS.get(activity) ?? "") : "";
}

/**
 * How the activity is established: a source-stated route or a publisher list.
 * The UI must be able to say which, because a list does not grade a route.
 */
export function peakActivityBasis(
  peak: Pick<Peak, "ascent" | "listIds">,
): "route" | "list" | null {
  if (peak.ascent) return "route";
  if (peak.listIds && peak.listIds.length > 0) return "list";
  return null;
}

/** True when the record carries enough evidence to publish as a peak activity. */
export function isPeakActivity(
  peak: Pick<Peak, "ascent" | "listIds">,
): boolean {
  return peakActivityId(peak) !== null;
}
