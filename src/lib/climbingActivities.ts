import type { ActivityId } from "../types/activity";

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
