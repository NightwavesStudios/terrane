import { getPlace } from "../data/catalogue";
import type { Discipline, Place, PlaceKind } from "../types/catalogue";

export const PLACE_KIND_LABELS: Record<PlaceKind, string> = {
  range: "Range",
  massif: "Massif",
  valley: "Valley",
  area: "Area",
  crag: "Crag",
  boulder_area: "Boulder area",
  cave_system: "Cave system",
  peak: "Peak",
};

export const DISCIPLINE_LABELS: Record<Discipline, string> = {
  summit: "Summit",
  scramble: "Scramble",
  mountaineering: "Mountaineering",
  trad: "Trad",
  sport: "Sport",
  multipitch: "Multipitch",
  bigwall: "Big wall",
  boulder: "Boulder",
  ice: "Ice",
  mixed: "Mixed",
  cave: "Cave",
};

export function placeKindLabel(kind: PlaceKind): string {
  return PLACE_KIND_LABELS[kind] ?? "Place";
}

export function disciplineLabel(discipline: Discipline): string {
  return DISCIPLINE_LABELS[discipline] ?? discipline;
}

export function placeClimbCount(place: Place): number | undefined {
  const climbs = place.facts?.climbs;
  return typeof climbs === "number" ? climbs : undefined;
}

/**
 * The destination a place belongs to: the Gunks and Red River Gorge are
 * destinations with their own names, while a New Hampshire area groups under
 * the state. Walking the parent chain keeps nested walls with their region.
 */
export function placeGroup(place: Place): string {
  let root = place;
  const seen = new Set<string>();
  while (root.parentSlug && !seen.has(root.slug)) {
    seen.add(root.slug);
    const parent = getPlace(root.parentSlug);
    if (!parent) break;
    root = parent;
  }
  if (root.slug === "the-gunks" || root.slug === "red-river-gorge") {
    return root.name;
  }
  return root.region ?? root.name;
}
