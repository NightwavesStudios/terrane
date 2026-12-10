import type { SavedLocation, SaveTarget, UserList } from "../types/record";

/** Keep the first copy of each kind+slug and trim stored names. */
export function uniqueLocations(locations: SavedLocation[]): SavedLocation[] {
  const seen = new Set<string>();
  const unique: SavedLocation[] = [];
  for (const location of locations) {
    const name = location.name.trim();
    const key = `${location.kind}:${location.slug}`;
    if (!location.slug || !name || seen.has(key)) continue;
    seen.add(key);
    unique.push({ kind: location.kind, slug: location.slug, name });
  }
  return unique;
}

export function listHasTarget(
  list: Pick<UserList, "objectiveSlugs" | "locations">,
  target: SaveTarget,
): boolean {
  if (target.kind === "peak") return list.objectiveSlugs.includes(target.slug);
  return (list.locations ?? []).some(
    (location) =>
      location.kind === target.kind && location.slug === target.slug,
  );
}

/** The list patch that adds the target when absent and removes it when present. */
export function listToggledTarget(
  list: UserList,
  target: SaveTarget,
): { objectiveSlugs?: string[]; locations?: SavedLocation[] } {
  if (target.kind === "peak") {
    const has = list.objectiveSlugs.includes(target.slug);
    return {
      objectiveSlugs: has
        ? list.objectiveSlugs.filter((slug) => slug !== target.slug)
        : [...list.objectiveSlugs, target.slug],
    };
  }

  const locations = list.locations ?? [];
  const has = listHasTarget(list, target);
  return {
    locations: has
      ? locations.filter(
          (location) =>
            !(location.kind === target.kind && location.slug === target.slug),
        )
      : uniqueLocations([
          ...locations,
          { kind: target.kind, slug: target.slug, name: target.name },
        ]),
  };
}

/**
 * The page a saved location opens. A cave saved before the cave catalogue left
 * main has no page, so it opens the climbing catalogue rather than a 404.
 */
export function savedLocationHref(
  location: Pick<SavedLocation, "kind" | "slug">,
): string {
  return location.kind === "cave"
    ? "/climbing"
    : `/places/${location.slug}`;
}
