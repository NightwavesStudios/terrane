import { ACTIVITY_DEFINITIONS, type ActivityId } from "../types/activity";

/**
 * The climbing spot styles folded into the activity catalogue's ids.
 *
 * A spot carries source styles; the four climbing activities are the product
 * view of them. Several styles fold into one activity, and a spot that carries
 * two of them still counts once, so this map is the only place the fold is
 * defined. `ExplorePage` counts the map layer with it, and the catalogue test
 * checks the four rendered numbers with it.
 *
 * Source, 2026-12-09: the 439-extract hierarchy export in `src/data/climbing/`,
 * mapped into `data/climbing-spots/` and audited by
 * `scripts/climbing/apply-spots.mjs`. A style is present only when the source
 * states it: an OpenBeta aggregate for that style, or an OSM tag.
 */
export const SPOT_DISCIPLINE_TO_ACTIVITY: Partial<
  Record<string, ActivityId>
> = {
  sport: "single-pitch-climbing",
  trad: "single-pitch-climbing",
  tr: "single-pitch-climbing",
  bouldering: "bouldering",
  deepwatersolo: "bouldering",
  alpine: "alpine-climbing",
  snow: "alpine-climbing",
  multipitch: "multi-pitch-climbing",
  aid: "multi-pitch-climbing",
  ice: "ice-climbing",
  mixed: "ice-climbing",
};

/** The activities a spot belongs to, once each, from its recorded styles. */
export function spotActivities(
  styles: Iterable<{ id: string; count: number }>,
): ActivityId[] {
  const activities = new Set<ActivityId>();
  for (const style of styles) {
    if (!(style.count > 0)) continue;
    const activity = SPOT_DISCIPLINE_TO_ACTIVITY[style.id];
    if (activity) activities.add(activity);
  }
  return [...activities];
}

/** Published label for one activity id, or the id when it has no definition. */
export function activityLabel(id: ActivityId): string {
  return (
    ACTIVITY_DEFINITIONS.find((definition) => definition.id === id)?.label ?? id
  );
}

/**
 * One discipline on a spot, with its weight.
 *
 * `weight` is the number of routes or problems when the source gives one, and
 * 1 when the source only states that the discipline is present. Weights are
 * summed when several styles fold into one activity (sport + trad + top rope
 * are one single-pitch weight), so a spot never contributes four equal slices
 * for one presence claim.
 */
export interface DisciplineWeight {
  key: ActivityId;
  weight: number;
}

/** A discipline with its share of the pie it belongs to, in 0 to 1. */
export interface DisciplineSlice extends DisciplineWeight {
  share: number;
}

/** Fold a spot's styles into weighted disciplines, heaviest first. */
export function spotWeights(
  styles: Iterable<{ id: string; count: number }>,
): DisciplineWeight[] {
  const totals = new Map<ActivityId, number>();
  for (const style of styles) {
    if (!(style.count > 0)) continue;
    const activity = SPOT_DISCIPLINE_TO_ACTIVITY[style.id];
    if (!activity) continue;
    totals.set(activity, (totals.get(activity) ?? 0) + style.count);
  }
  return [...totals.entries()]
    .map(([key, weight]) => ({ key, weight }))
    .sort((a, b) => b.weight - a.weight || a.key.localeCompare(b.key));
}

/** Divide each weight by the total, so the slices sum to exactly 1. */
export function sliceShares(weights: Iterable<DisciplineWeight>): DisciplineSlice[] {
  const list = [...weights].filter((entry) => entry.weight > 0);
  const total = list.reduce((sum, entry) => sum + entry.weight, 0);
  if (total <= 0) return [];
  return list.map((entry) => ({ ...entry, share: entry.weight / total }));
}

/** The pie for one spot: its own weights divided by their own sum. */
export function spotSlices(
  styles: Iterable<{ id: string; count: number }>,
): DisciplineSlice[] {
  return sliceShares(spotWeights(styles));
}

/**
 * The site-wide pie: the sum of every spot's weight per discipline over the
 * sum of all weights. A crag with four disciplines therefore contributes its
 * route counts once, not one full slice per discipline.
 */
export function siteSlices(
  spots: Iterable<{ disciplines: Iterable<{ id: string; count: number }> }>,
): DisciplineSlice[] {
  const totals = new Map<ActivityId, number>();
  for (const spot of spots) {
    for (const entry of spotWeights(spot.disciplines)) {
      totals.set(entry.key, (totals.get(entry.key) ?? 0) + entry.weight);
    }
  }
  return sliceShares(
    [...totals.entries()].map(([key, weight]) => ({ key, weight })),
  );
}

/**
 * The headline number per discipline: spots where the discipline appears at
 * all, whatever its weight. This is deliberately not the pie share.
 */
export function areaCounts(
  spots: Iterable<{ disciplines: Iterable<{ id: string; count: number }> }>,
): Map<ActivityId, number> {
  const counts = new Map<ActivityId, number>();
  for (const spot of spots) {
    for (const activity of spotActivities(spot.disciplines)) {
      counts.set(activity, (counts.get(activity) ?? 0) + 1);
    }
  }
  return counts;
}
