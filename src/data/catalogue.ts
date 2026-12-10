import type {
  Catalogue,
  CatalogueList,
  Objective,
  Place,
  Provenance,
  RouteListSeed,
} from "../types/catalogue";
import type { Peak, PeakActivityId } from "../types/geography";
import {
  isPeakActivity,
  peakActivityId,
} from "../lib/peakActivity";
import { LIST_SEEDS, type MountainList } from "./lists";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import { WORLD_SUMMIT_PEAKS } from "./worldSummits";
import {
  TENSLEEP_LIST,
  TENSLEEP_PLACE,
  TENSLEEP_ROUTES,
} from "./tensleep";

/** A published peak list as membership input: metadata plus ordered peak slugs. */
export interface ListSeed extends Omit<MountainList, "peaks"> {
  peakSlugs: string[];
}

/**
 * Collapse list entries into one catalogue record per physical summit.
 *
 * The same summit can appear on several publisher lists. Its lists and ranks
 * are memberships, not duplicate peaks: search, logging, the globe and the peak
 * page must all use the same record.
 */
export function buildPeakCatalogue(lists: readonly MountainList[]): Peak[] {
  const bySlug = new Map<string, Peak>();

  for (const list of lists) {
    for (const entry of list.peaks) {
      const existing = bySlug.get(entry.slug);
      if (!existing) {
        bySlug.set(entry.slug, {
          ...entry,
          listIds: [...new Set([...(entry.listIds ?? []), list.id])],
          listRanks:
            entry.rank === undefined ? undefined : { [list.id]: entry.rank },
        });
        continue;
      }

      existing.listIds = [
        ...new Set([
          ...(existing.listIds ?? []),
          ...(entry.listIds ?? []),
          list.id,
        ]),
      ];
      if (entry.rank !== undefined) {
        existing.listRanks = {
          ...(existing.listRanks ?? {}),
          [list.id]: entry.rank,
        };
      }

      // Keep the first complete fact for shared peaks; fill only what is missing.
      existing.elevationFt ??= entry.elevationFt;
      existing.prominenceM ??= entry.prominenceM;
      existing.prominenceFt ??= entry.prominenceFt;
      existing.location ??= entry.location;
      existing.range ??= entry.range;
      existing.description ??= entry.description;
      existing.lat ??= entry.lat;
      existing.lon ??= entry.lon;
      existing.isHighpoint ??= entry.isHighpoint;
      existing.sourceUrl ??= entry.sourceUrl;
      existing.elevationSourceUrl ??= entry.elevationSourceUrl;
      existing.osmUrl ??= entry.osmUrl;
    }
  }

  return [...bySlug.values()];
}

/**
 * The projection invents nothing: disciplines stay empty (unknown), and
 * provenance carries only the source URLs the peak record already has. No
 * licence, verification date or confidence value is manufactured.
 */
function provenanceFor(peak: Peak): Provenance[] {
  const urls = [peak.sourceUrl, peak.elevationSourceUrl, peak.osmUrl].filter(
    (url): url is string => Boolean(url),
  );
  return [...new Set(urls)].map((sourceUrl) => ({ sourceUrl }));
}

function placeFor(peak: Peak): Place {
  return {
    slug: peak.slug,
    name: peak.name,
    kind: "peak",
    region: peak.location,
    lat: peak.lat,
    lon: peak.lon,
    disciplines: [],
    coverage: "verified",
    summary: peak.description,
    sources: provenanceFor(peak),
  };
}

function objectiveFor(peak: Peak): Objective {
  const activity = peakActivityId(peak);
  return {
    slug: peak.slug,
    name: peak.name,
    kind: "summit",
    placeSlug: peak.slug,
    disciplines: [],
    elevationM: peak.elevationM,
    peak,
    ...(activity ? { activity } : {}),
    sources: provenanceFor(peak),
  };
}

/**
 * Resolve ordered membership slugs against the objective index.
 *
 * Deterministic rules: empty slugs are ignored; a repeated slug keeps its first
 * position; a slug with no objective is dropped rather than rendered as a
 * broken row.
 */
export function resolveObjectiveSlugs(
  slugs: readonly string[],
  objectives: ReadonlyMap<string, Objective>,
): string[] {
  const seen = new Set<string>();
  const resolved: string[] = [];

  for (const slug of slugs) {
    if (!slug || seen.has(slug) || !objectives.has(slug)) continue;
    seen.add(slug);
    resolved.push(slug);
  }

  return resolved;
}

function listMetadata(seed: ListSeed): Omit<ListSeed, "peakSlugs"> {
  const copy: Partial<ListSeed> = { ...seed };
  delete copy.peakSlugs;
  return copy as Omit<ListSeed, "peakSlugs">;
}

/**
 * Build the peak catalogue from a peak pool and ordered list memberships.
 *
 * Peaks are deduplicated by slug, first occurrence wins. Every list is built
 * from its `peakSlugs`; a missing objective is dropped, a duplicate is ignored
 * and an empty list is valid.
 */
export function buildCatalogue(
  peaks: readonly Peak[],
  lists: readonly ListSeed[] = [],
  additionalPlaces: readonly Place[] = [],
): Catalogue {
  const unique: Peak[] = [];
  const seen = new Set<string>();

  for (const peak of peaks) {
    if (!peak.slug || seen.has(peak.slug)) continue;
    seen.add(peak.slug);
    unique.push(peak);
  }

  const peakPlaces = unique.map(placeFor);
  const objectives = unique.map(objectiveFor);
  const objectiveBySlug = new Map(
    objectives.map((objective) => [objective.slug, objective]),
  );

  /* Non-peak places share the catalogue namespace with peak places. A place
     whose slug is empty or collides with a peak is dropped rather than
     shadowing a summit or creating a duplicate route. */
  const placeSlugs = new Set(peakPlaces.map((place) => place.slug));
  const extraPlaces: Place[] = [];
  for (const place of additionalPlaces) {
    if (!place.slug || placeSlugs.has(place.slug)) continue;
    placeSlugs.add(place.slug);
    extraPlaces.push(place);
  }

  const catalogueLists: CatalogueList[] = lists.map((seed) => {
    const objectiveSlugs = resolveObjectiveSlugs(seed.peakSlugs, objectiveBySlug);
    const listObjectives = objectiveSlugs.map(
      (slug) => objectiveBySlug.get(slug) as Objective,
    );
    // A shared peak has a different rank in each publisher list. The list view
    // carries that list's rank, not the rank from whichever list saw it first.
    const listPeaks = listObjectives.flatMap((objective) => {
      const peak = objective.peak;
      if (!peak) return [];
      return [{ ...peak, rank: peak.listRanks?.[seed.id] ?? peak.rank }];
    });

    return {
      ...listMetadata(seed),
      subject: "peak",
      objectiveSlugs,
      objectives: listObjectives,
      peaks: listPeaks,
    };
  });

  return { places: [...peakPlaces, ...extraPlaces], objectives, lists: catalogueLists };
}

export interface UnifiedCatalogueInput {
  peaks: readonly Peak[];
  lists: readonly ListSeed[];
  places?: readonly Place[];
  objectives?: readonly Objective[];
  routeLists?: readonly RouteListSeed[];
}

/**
 * Build the complete catalogue: peak lists first, then sourced non-peak
 * objectives and their curated lists. Route lists never receive a peak-shaped
 * projection; their membership is objective slugs, and progress is per subject.
 */
export function buildUnifiedCatalogue(input: UnifiedCatalogueInput): Catalogue {
  const base = buildCatalogue(input.peaks, input.lists, input.places);
  const placeSlugs = new Set(base.places.map((place) => place.slug));
  const objectives = [...base.objectives];
  const objectiveBySlug = new Map(
    objectives.map((objective) => [objective.slug, objective]),
  );

  for (const objective of input.objectives ?? []) {
    if (!objective.slug || objectiveBySlug.has(objective.slug)) continue;
    if (!objective.placeSlug || !placeSlugs.has(objective.placeSlug)) continue;
    objectiveBySlug.set(objective.slug, objective);
    objectives.push(objective);
  }

  const routeObjectiveSlugs = new Set(
    objectives
      .filter((objective) => objective.kind !== "summit")
      .map((objective) => objective.slug),
  );

  const routeLists: CatalogueList[] = (input.routeLists ?? []).map((seed) => {
    const objectiveSlugs = resolveObjectiveSlugs(
      seed.objectiveSlugs,
      objectiveBySlug,
    ).filter((slug) => routeObjectiveSlugs.has(slug));
    const listObjectives = objectiveSlugs.map(
      (slug) => objectiveBySlug.get(slug) as Objective,
    );

    return {
      ...seed,
      subject: "route",
      objectiveSlugs,
      objectives: listObjectives,
      peaks: [],
    };
  });

  return {
    places: base.places,
    objectives,
    lists: [...base.lists, ...routeLists],
  };
}

function peakListSeeds(seeds: readonly MountainList[]): ListSeed[] {
  return seeds.map((seed) => {
    const metadata: Partial<MountainList> = { ...seed };
    delete metadata.peaks;
    return {
      ...(metadata as Omit<MountainList, "peaks">),
      peakSlugs: seed.peaks.map((peak) => peak.slug),
    };
  });
}

/** Build the runtime catalogue from the raw publisher-list seeds. */
export function catalogueFromSeeds(
  seeds: readonly MountainList[],
  additionalPlaces: readonly Place[] = [],
): Catalogue {
  return buildCatalogue(
    buildPeakCatalogue(seeds),
    peakListSeeds(seeds),
    additionalPlaces,
  );
}

/** A summit ships only with a real, in-range coordinate. */
function hasPublishedCoordinate(peak: Peak): boolean {
  return (
    typeof peak.lat === "number" &&
    Number.isFinite(peak.lat) &&
    typeof peak.lon === "number" &&
    Number.isFinite(peak.lon) &&
    !(peak.lat === 0 && peak.lon === 0)
  );
}

const SEED_PEAKS: Peak[] = [
  ...buildPeakCatalogue(LIST_SEEDS),
  ...WORLD_SUMMIT_PEAKS,
];

/**
 * A published summit must name an activity, not only a mountain.
 *
 * Publisher-list membership is a peak-bagging objective. A global-index
 * summit needs a source-stated standard route. A bare Wikidata identity has
 * neither, so it stays in the raw source snapshot and out of the catalogue.
 */
const ACTIVITY_PEAKS: Peak[] = SEED_PEAKS.filter(isPeakActivity);

/** Identity-only summits retained in the source snapshot, never published. */
export const IDENTITY_ONLY_PEAKS: Peak[] = SEED_PEAKS.filter(
  (peak) => !isPeakActivity(peak),
);

/**
 * Publisher-list sub-summits that publish no coordinate.
 *
 * They stay here as the exclusion list the verification report counts, but they
 * are not shipped: a summit the catalogue cannot place is not a discoverable
 * POI. Their publisher list keeps the raw membership.
 */
export const UNPLACEABLE_PEAKS: Peak[] = ACTIVITY_PEAKS.filter(
  (peak) => !hasPublishedCoordinate(peak),
);

/**
 * The full source-level summit catalogue, before the doability gate. The
 * verifier reads this so a discarded summit can be reconsidered on a later
 * run; the app and its count surfaces read the gated `CATALOGUE` below.
 */
const SOURCE_CATALOGUE: Catalogue = buildUnifiedCatalogue({
  // Publisher-list objectives first, so an existing identity always wins, then
  // the global index of mountains no list covers. Identity-only summits never
  // enter the published catalogue.
  peaks: ACTIVITY_PEAKS.filter(hasPublishedCoordinate),
  lists: peakListSeeds(LIST_SEEDS),
  places: [TENSLEEP_PLACE],
  objectives: TENSLEEP_ROUTES,
  routeLists: [TENSLEEP_LIST],
});

export const ALL_PEAKS: Peak[] = SOURCE_CATALOGUE.objectives.flatMap(
  (objective) => (objective.peak ? [objective.peak] : []),
);

/** Source-level lists, before the doability gate. For verifiers and audits. */
export const ALL_LISTS = SOURCE_CATALOGUE.lists;

/** Source-level lookups, used only by audits and source-integrity tests. */
export function getSourcePeak(slug: string): Peak | undefined {
  return ALL_PEAKS.find((peak) => peak.slug === slug);
}

export function getSourceList(idOrSlug: string) {
  return ALL_LISTS.find(
    (list) => list.slug === idOrSlug || list.id === idOrSlug,
  );
}

export function getSourceListForPeak(peak: Peak) {
  return ALL_LISTS.filter((list) => list.objectiveSlugs.includes(peak.slug));
}

/** Only a summit with a positive doability verdict is shipped. */
export const CATALOGUE: Catalogue = buildUnifiedCatalogue({
  peaks: ALL_PEAKS.filter((peak) => isDoabilityVerified("peak", peak.slug)),
  lists: peakListSeeds(LIST_SEEDS),
  places: [TENSLEEP_PLACE],
  objectives: TENSLEEP_ROUTES,
  routeLists: [TENSLEEP_LIST],
});

/** Peak-shaped projection of the shipped catalogue. */
export const PEAKS: Peak[] = CATALOGUE.objectives.flatMap((objective) =>
  objective.peak ? [objective.peak] : [],
);

/**
 * The published summit layer: every named peak with a source record.
 *
 * A positive doability verdict still decides the verified tier, and it is still
 * the only way to a "verified" badge. It is no longer the only way to a page.
 * Chris's rule for weak places already governs the climbing layer: keep the
 * source-backed record, badge what it is, and rank it below the checked rows.
 * Summits now follow the same rule, so a famous peak whose access page the
 * verifier could not open is visible as "Source only" instead of missing.
 *
 * Tier order is the ranking: verified peak activities first, then source-only
 * peak activities, then identity-only summit records.
 */
export const SOURCE_ONLY_PEAKS: Peak[] = ALL_PEAKS.filter(
  (peak) => !isDoabilityVerified("peak", peak.slug),
).sort((a, b) => a.name.localeCompare(b.name));

/** Identity-only summits with a published coordinate. No activity is claimed. */
export const IDENTITY_PEAK_RECORDS: Peak[] = IDENTITY_ONLY_PEAKS.filter(
  hasPublishedCoordinate,
).sort((a, b) => a.name.localeCompare(b.name));

/** Every summit that has a real page, in ranking order. */
export const PEAK_RECORDS: Peak[] = [
  ...PEAKS,
  ...SOURCE_ONLY_PEAKS,
  ...IDENTITY_PEAK_RECORDS,
];

export const PEAK_RECORD_BY_SLUG = new Map(
  PEAK_RECORDS.map((peak) => [peak.slug, peak]),
);

/**
 * Old or shortened summit URLs that must keep working. A key resolves to the
 * canonical slug; the page redirects rather than serving two copies.
 */
export const PEAK_SLUG_ALIASES: Record<string, string> = {
  everest: "mount-everest",
};

export type PeakEvidenceTier = "verified" | "source" | "identity";

/** How a published summit record is evidenced. Never claims a check it lacks. */
export function peakEvidenceTier(peak: Peak): PeakEvidenceTier {
  if (isDoabilityVerified("peak", peak.slug)) return "verified";
  return isPeakActivity(peak) ? "source" : "identity";
}

/** A published summit page by slug, following the known short aliases. */
export function getPeakRecord(slug: string): Peak | undefined {
  return (
    PEAK_RECORD_BY_SLUG.get(slug) ??
    PEAK_RECORD_BY_SLUG.get(PEAK_SLUG_ALIASES[slug] ?? "")
  );
}

/** The canonical slug for a published summit URL, or null for a 404. */
export function canonicalPeakSlug(slug: string): string | null {
  if (PEAK_RECORD_BY_SLUG.has(slug)) return slug;
  const alias = PEAK_SLUG_ALIASES[slug];
  return alias && PEAK_RECORD_BY_SLUG.has(alias) ? alias : null;
}

const peakActivityCounts: Record<PeakActivityId, number> = {
  hike: 0,
  scramble: 0,
  mountaineering: 0,
  "peak-bagging": 0,
};
for (const peak of PEAKS) {
  const activity = peakActivityId(peak);
  if (activity) peakActivityCounts[activity] += 1;
}

/** Activity admission totals for the published peak layer. */
export const PEAK_ACTIVITY_COUNTS = {
  sourceSummits: SEED_PEAKS.length,
  published: PEAKS.length,
  unplaceable: UNPLACEABLE_PEAKS.length,
  identityOnly: IDENTITY_ONLY_PEAKS.length,
  /** Published peak activities without a positive access verdict. */
  sourceOnly: SOURCE_ONLY_PEAKS.length,
  /** Every summit page: verified + source-only activities + identity records. */
  records: PEAK_RECORDS.length,
  byActivity: peakActivityCounts,
} as const;
export const ROUTE_OBJECTIVES: Objective[] = CATALOGUE.objectives.filter(
  (objective) => objective.kind !== "summit",
);
export const LISTS: CatalogueList[] = CATALOGUE.lists;
/** Published verified non-peak places; the global spot layer is loaded separately. */
export const PLACES: Place[] = CATALOGUE.places.filter(
  (place) => place.kind !== "peak",
);

export const PEAKS_BY_SLUG = new Map(PEAKS.map((peak) => [peak.slug, peak]));
export const OBJECTIVE_BY_SLUG = new Map(
  CATALOGUE.objectives.map((objective) => [objective.slug, objective]),
);
export const PLACE_BY_SLUG = new Map(
  CATALOGUE.places.map((place) => [place.slug, place]),
);
export const LIST_BY_ID = new Map(LISTS.map((list) => [list.id, list]));
export const LIST_BY_SLUG = new Map(LISTS.map((list) => [list.slug, list]));
export const OBJECTIVE_NAMES = new Map(
  CATALOGUE.objectives.map((objective) => [objective.slug, objective.name]),
);

export function getPeak(slug: string): Peak | undefined {
  return OBJECTIVE_BY_SLUG.get(slug)?.peak;
}

export function getObjective(slug: string): Objective | undefined {
  return OBJECTIVE_BY_SLUG.get(slug);
}

export function getPlace(slug: string): Place | undefined {
  return PLACE_BY_SLUG.get(slug);
}

export function getList(slug: string): CatalogueList | undefined {
  return LIST_BY_SLUG.get(slug) ?? LIST_BY_ID.get(slug);
}

/** Membership is read from the lists, not from a peak's denormalised listIds. */
export function getListForPeak(peak: Peak): CatalogueList[] {
  return LISTS.filter(
    (list) => list.subject === "peak" && list.objectiveSlugs.includes(peak.slug),
  );
}

export function getListsForPlace(placeSlug: string): CatalogueList[] {
  return LISTS.filter((list) =>
    list.objectives.some((objective) => objective.placeSlug === placeSlug),
  );
}

export function getObjectivesForPlace(placeSlug: string): Objective[] {
  return CATALOGUE.objectives.filter(
    (objective) => objective.placeSlug === placeSlug,
  );
}

export function listShortName(
  list: Pick<CatalogueList, "shortName" | "title">,
): string {
  return list.shortName ?? list.title;
}

export function peakRankInList(
  peak: Peak,
  listId: string | undefined,
): number | undefined {
  return listId ? (peak.listRanks?.[listId] ?? peak.rank) : peak.rank;
}

export function peakListLabel(peak: Peak): string {
  return getListForPeak(peak)
    .map((list) => listShortName(list))
    .join(" · ");
}

/** A short provenance label for a summit row, list membership or not. */
export function peakContextLabel(peak: Peak): string {
  return peakListLabel(peak) || "Global summit index";
}
