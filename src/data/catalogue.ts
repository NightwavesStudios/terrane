import type {
  Catalogue,
  CatalogueList,
  Objective,
  Place,
  Provenance,
} from "../types/catalogue";
import type { Peak } from "../types/geography";
import { LIST_SEEDS, type MountainList } from "./lists";
import { PLACE_SEEDS } from "./places";

/** A published list as membership input: metadata plus ordered objective slugs. */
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
    summary: peak.description,
    sources: provenanceFor(peak),
  };
}

function objectiveFor(peak: Peak): Objective {
  return {
    slug: peak.slug,
    name: peak.name,
    kind: "summit",
    placeSlug: peak.slug,
    disciplines: [],
    elevationM: peak.elevationM,
    peak,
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
 * Build the catalogue from a peak pool and ordered list memberships.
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
      objectiveSlugs,
      objectives: listObjectives,
      peaks: listPeaks,
    };
  });

  return { places: [...peakPlaces, ...extraPlaces], objectives, lists: catalogueLists };
}

/** Build the runtime catalogue from the raw publisher-list seeds. */
export function catalogueFromSeeds(
  seeds: readonly MountainList[],
  additionalPlaces: readonly Place[] = [],
): Catalogue {
  const peaks = buildPeakCatalogue(seeds);
  const lists: ListSeed[] = seeds.map((seed) => {
    const metadata: Partial<MountainList> = { ...seed };
    delete metadata.peaks;
    return {
      ...(metadata as Omit<MountainList, "peaks">),
      peakSlugs: seed.peaks.map((peak) => peak.slug),
    };
  });

  return buildCatalogue(peaks, lists, additionalPlaces);
}

export const CATALOGUE: Catalogue = catalogueFromSeeds(LIST_SEEDS, PLACE_SEEDS);

/** Peak-shaped projection of the catalogue, kept for existing consumers. */
export const PEAKS: Peak[] = CATALOGUE.objectives.flatMap((objective) =>
  objective.peak ? [objective.peak] : [],
);
export const LISTS: CatalogueList[] = CATALOGUE.lists;
/** Non-peak places, in seed order, for the crag/place index and map. */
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
  return LISTS.filter((list) => list.objectiveSlugs.includes(peak.slug));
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
