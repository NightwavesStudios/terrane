import metaRaw from "../../data/activity-meta.json";
import {
  ACTIVITY_DEFINITIONS,
  ACTIVITY_GROUP_DEFINITIONS,
  type ActivityGroupId,
  type ActivityId,
  type ActivityPlace,
  type ActivityPlaceCollection,
  type ActivitySearchEntry,
} from "../types/activity";

interface ActivityMetaFile {
  version: number;
  checkedAt: string;
  count: number;
  curatedCount: number;
  generatedCount: number;
  quarantinedCount: number;
  countries: number;
  activityCount: number;
  groupCounts: Record<ActivityGroupId, number>;
  groupActivityCounts: Record<ActivityGroupId, Partial<Record<ActivityId, number>>>;
  activityCounts: Record<ActivityId, number>;
  primaryActivityCounts: Record<ActivityId, number>;
  curatedSlugsByGroup: Record<ActivityGroupId, string[]>;
}

export interface ActivityGroupData {
  checkedAt: string;
  places: ActivityPlace[];
  curatedSlugs: Set<string>;
}

const meta = metaRaw as ActivityMetaFile;
const ACTIVITY_BASE = `${import.meta.env.BASE_URL}data/activity`;

/**
 * The catalogue's metadata, kept out of the generated payloads so a category
 * tab can name itself and show its count before the 4 MB category bundle
 * arrives. The full records are loaded by `loadActivityGroup`.
 */
export const ACTIVITY_META = {
  checkedAt: meta.checkedAt,
  count: meta.count,
  curatedCount: meta.curatedCount,
  generatedCount: meta.generatedCount,
  quarantinedCount: meta.quarantinedCount,
  countries: meta.countries,
  activities: meta.activityCount,
} as const;

export const ACTIVITY_GROUPS = ACTIVITY_GROUP_DEFINITIONS;

export const ACTIVITY_GROUP_COUNTS = meta.groupCounts;
export const ACTIVITY_GROUP_ACTIVITY_COUNTS = meta.groupActivityCounts;
export const ACTIVITY_COUNTS = meta.activityCounts;
export const ACTIVITY_PRIMARY_COUNTS = meta.primaryActivityCounts;

export const ACTIVITY_LABELS: Record<ActivityId, string> = Object.fromEntries(
  ACTIVITY_DEFINITIONS.map((activity) => [activity.id, activity.label]),
) as Record<ActivityId, string>;

export const ACTIVITY_BY_ID = new Map(
  ACTIVITY_DEFINITIONS.map((activity) => [activity.id, activity]),
);

export function activityLabel(id: ActivityId): string {
  return ACTIVITY_LABELS[id] ?? id;
}

export function activityGroupLabel(id: ActivityGroupId): string {
  return ACTIVITY_GROUP_DEFINITIONS.find((group) => group.id === id)?.label ?? id;
}

export function activityGroupOf(place: ActivityPlace): ActivityGroupId {
  const primary = place.activities[0];
  return ACTIVITY_DEFINITIONS.find((activity) => activity.id === primary)?.group ?? "trail";
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function activityPlaceSearchText(place: ActivityPlace): string {
  return normalizeSearchText(
    [
      place.name,
      place.country,
      place.region,
      place.summary,
      ...place.activities.map(activityLabel),
    ].join(" "),
  );
}

export function activitySearchEntryText(entry: ActivitySearchEntry): string {
  return normalizeSearchText(
    [entry.n, entry.c, entry.r, ...entry.a.map(activityLabel)].join(" "),
  );
}

/** Primary activity first, then any other labels, for a compact row. */
export function activityPlaceSummary(place: ActivityPlace): string {
  return place.activities.map(activityLabel).join(" · ");
}

const groupCache = new Map<ActivityGroupId, Promise<ActivityGroupData>>();
let indexPromise: Promise<Record<string, ActivityGroupId>> | null = null;
let searchPromise: Promise<ActivitySearchEntry[]> | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`Activity data returned ${response.status}.`);
  }
  return (await response.json()) as T;
}

/** Load one category only. The generated and curated records are already merged. */
export function loadActivityGroup(group: ActivityGroupId): Promise<ActivityGroupData> {
  const cached = groupCache.get(group);
  if (cached) return cached;

  const request = fetchJson<ActivityPlaceCollection>(
    `${ACTIVITY_BASE}/${group}.json`,
  ).then((collection) => {
    if (!Array.isArray(collection.places)) {
      throw new Error(`The ${activityGroupLabel(group)} data is malformed.`);
    }
    return {
      checkedAt: collection.checkedAt,
      places: collection.places,
      curatedSlugs: new Set(meta.curatedSlugsByGroup[group] ?? []),
    };
  });

  groupCache.set(group, request);
  request.catch(() => groupCache.delete(group));
  return request;
}

/**
 * Load the compact cross-category index used by Discover. It carries only the
 * fields a result row needs, so searching all activities does not fetch four
 * multi-megabyte detail bundles.
 */
export function loadActivitySearch(): Promise<ActivitySearchEntry[]> {
  if (searchPromise) return searchPromise;
  searchPromise = fetchJson<{ version: number; places: ActivitySearchEntry[] }>(
    `${ACTIVITY_BASE}/search.json`,
  )
    .then((payload) => {
      if (!Array.isArray(payload.places)) {
        throw new Error("The activity search index is malformed.");
      }
      return payload.places;
    })
    .catch((error: unknown) => {
      searchPromise = null;
      throw error;
    });
  return searchPromise;
}

/** Resolve a detail route without loading every category. */
export async function loadActivityPlace(
  slug: string,
): Promise<ActivityPlace | undefined> {
  if (!indexPromise) {
    indexPromise = fetchJson<{ groups: Record<string, ActivityGroupId> }>(
      `${ACTIVITY_BASE}/index.json`,
    )
      .then((payload) => payload.groups)
      .catch((error: unknown) => {
        indexPromise = null;
        throw error;
      });
  }
  const index = await indexPromise;
  const group = index[slug];
  if (!group) return undefined;
  const data = await loadActivityGroup(group);
  return data.places.find((place) => place.slug === slug);
}
