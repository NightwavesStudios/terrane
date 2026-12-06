import metaRaw from "../../data/activity-meta.json";
import { loadDoability } from "../lib/doability";
import {
  ACTIVITY_DEFINITIONS,
  ACTIVITY_GROUP_DEFINITIONS,
  LEGACY_ACTIVITY_ALIASES,
  activityDisciplineFor,
  activityGroupFor,
  type ActivityGroupId,
  type ActivityId,
  type ActivityPlace,
  type ActivityPlaceCollection,
  type ActivitySearchEntry,
  type RecordedActivityId,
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
  groupActivityCounts: Record<
    ActivityGroupId,
    Partial<Record<RecordedActivityId, number>>
  >;
  activityCounts: Partial<Record<RecordedActivityId, number>>;
  primaryActivityCounts: Partial<Record<RecordedActivityId, number>>;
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
 * tab can name itself and show its count before the category bundle arrives.
 * The full records are loaded by `loadActivityGroup`.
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

export const ACTIVITY_LABELS: Record<RecordedActivityId, string> = Object.fromEntries([
  ...ACTIVITY_DEFINITIONS.map((activity) => [activity.id, activity.label]),
  ...Object.entries(LEGACY_ACTIVITY_ALIASES).map(([id, alias]) => [
    id,
    alias.label,
  ]),
]) as Record<RecordedActivityId, string>;

export const ACTIVITY_BY_ID = new Map(
  ACTIVITY_DEFINITIONS.map((activity) => [activity.id, activity]),
);

export function activityLabel(id: RecordedActivityId): string {
  return ACTIVITY_LABELS[id] ?? id;
}

export function activityGroupLabel(id: ActivityGroupId): string {
  return ACTIVITY_GROUP_DEFINITIONS.find((group) => group.id === id)?.label ?? id;
}

/** Disciplines belonging to one main category, in taxonomy order. */
export function activityDisciplineOptions(
  group: ActivityGroupId,
): readonly (typeof ACTIVITY_DEFINITIONS)[number][] {
  return ACTIVITY_DEFINITIONS.filter(
    (definition) => definition.group === group,
  );
}

export function activityGroupOf(place: ActivityPlace): ActivityGroupId {
  return activityGroupFor(place.activities[0]);
}

/** The modern discipline of a place's primary activity. */
export function activityDisciplineOf(place: ActivityPlace): ActivityId {
  return activityDisciplineFor(place.activities[0]);
}

/** Whether a place belongs to a discipline, following legacy aliases. */
export function placeHasDiscipline(
  place: ActivityPlace,
  discipline: ActivityId,
): boolean {
  return place.activities.some(
    (activity) => activityDisciplineFor(activity) === discipline,
  );
}

/**
 * Membership count for a discipline in the generated metadata. Aliases are
 * folded into their modern discipline, so whitewater is counted under
 * kayaking and alpine skiing under skiing.
 */
export function activityDisciplineCount(
  group: ActivityGroupId,
  discipline: ActivityId,
): number {
  const counts = meta.groupActivityCounts[group] ?? {};
  let total = 0;
  for (const [id, count] of Object.entries(counts)) {
    if (activityDisciplineFor(id as RecordedActivityId) === discipline) {
      total += count ?? 0;
    }
  }
  return total;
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
  return [...new Set(place.activities.map(activityLabel))].join(" · ");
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

  const request = Promise.all([
    fetchJson<ActivityPlaceCollection>(`${ACTIVITY_BASE}/${group}.json`),
    loadDoability(),
  ]).then(([collection, doability]) => {
    if (!Array.isArray(collection.places)) {
      throw new Error(`The ${activityGroupLabel(group)} data is malformed.`);
    }
    return {
      checkedAt: collection.checkedAt,
      places: collection.places.filter((place) =>
        doability.sets.activity.has(place.slug),
      ),
      curatedSlugs: new Set(meta.curatedSlugsByGroup[group] ?? []),
    };
  });

  groupCache.set(group, request);
  request.catch(() => groupCache.delete(group));
  return request;
}

/**
 * Load the compact cross-category index used by Discover. It carries only the
 * fields a result row needs, so searching all activities does not fetch every
 * multi-megabyte detail bundle.
 */
export function loadActivitySearch(): Promise<ActivitySearchEntry[]> {
  if (searchPromise) return searchPromise;
  searchPromise = Promise.all([
    fetchJson<{ version: number; places: ActivitySearchEntry[] }>(
      `${ACTIVITY_BASE}/search.json`,
    ),
    loadDoability(),
  ])
    .then(([payload, doability]) => {
      if (!Array.isArray(payload.places)) {
        throw new Error("The activity search index is malformed.");
      }
      return payload.places.filter((place) =>
        doability.sets.activity.has(place.s),
      );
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
