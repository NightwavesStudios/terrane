import type {
  Catalogue,
  Objective,
  Place,
  Provenance,
} from "../types/catalogue";
import type { Peak, PeakActivityId } from "../types/geography";
import { isPeakActivity, peakActivityId } from "../lib/peakActivity";
import { SUMMIT_ROSTER_PEAKS } from "./summits";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import { WORLD_SUMMIT_PEAKS } from "./worldSummits";
import { TENSLEEP_PLACE, TENSLEEP_ROUTES } from "./tensleep";

/**
 * Collapse every source group into one catalogue record per physical summit.
 *
 * The same summit can appear in several publisher rosters and in the global
 * index. Those are source records, not duplicate peaks: search, the globe and
 * the peak page must all use the same record.
 */
export function mergePeakRecords(groups: readonly (readonly Peak[])[]): Peak[] {
  const bySlug = new Map<string, Peak>();

  for (const group of groups) {
    for (const entry of group) {
      const existing = bySlug.get(entry.slug);
      if (!existing) {
        bySlug.set(entry.slug, { ...entry });
        continue;
      }

      existing.rosterObjective ??= entry.rosterObjective;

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
      existing.ascent ??= entry.ascent;
      existing.ascentLabel ??= entry.ascentLabel;
      existing.ascentSourceUrl ??= entry.ascentSourceUrl;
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
 * Build the catalogue from a peak pool and the sourced non-peak records.
 *
 * Peaks are deduplicated by slug, first occurrence wins. A non-peak place
 * whose slug is empty or collides with a peak is dropped rather than
 * shadowing a summit. An objective whose place is absent is dropped too.
 */
export function buildCatalogue(
  peaks: readonly Peak[],
  additionalPlaces: readonly Place[] = [],
  additionalObjectives: readonly Objective[] = [],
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
  const placeSlugs = new Set(peakPlaces.map((place) => place.slug));
  const extraPlaces: Place[] = [];
  for (const place of additionalPlaces) {
    if (!place.slug || placeSlugs.has(place.slug)) continue;
    placeSlugs.add(place.slug);
    extraPlaces.push(place);
  }

  const objectiveSlugs = new Set(objectives.map((objective) => objective.slug));
  for (const objective of additionalObjectives) {
    if (!objective.slug || objectiveSlugs.has(objective.slug)) continue;
    if (!objective.placeSlug || !placeSlugs.has(objective.placeSlug)) continue;
    objectiveSlugs.add(objective.slug);
    objectives.push(objective);
  }

  return { places: [...peakPlaces, ...extraPlaces], objectives };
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

/* Publisher rosters first, so a roster record wins an identity, then the global
   index of mountains no roster names. */
const SEED_PEAKS: Peak[] = mergePeakRecords([
  SUMMIT_ROSTER_PEAKS,
  WORLD_SUMMIT_PEAKS,
]);

/**
 * A published summit must name an activity, not only a mountain.
 *
 * A publisher roster states a peak-bagging objective. A global-index summit
 * needs a source-stated standard route. A bare Wikidata identity has neither,
 * so it stays in the raw source snapshot and out of the catalogue.
 */
const ACTIVITY_PEAKS: Peak[] = SEED_PEAKS.filter(isPeakActivity);

/** Identity-only summits retained in the source snapshot, never published. */
export const IDENTITY_ONLY_PEAKS: Peak[] = SEED_PEAKS.filter(
  (peak) => !isPeakActivity(peak),
);

/**
 * Publisher-roster sub-summits that publish no coordinate.
 *
 * They stay here as the exclusion list the verification report counts, but they
 * are not shipped: a summit the catalogue cannot place is not a discoverable
 * POI.
 */
export const UNPLACEABLE_PEAKS: Peak[] = ACTIVITY_PEAKS.filter(
  (peak) => !hasPublishedCoordinate(peak),
);

/**
 * The full source-level summit catalogue, before the doability gate. The
 * verifier reads this so a discarded summit can be reconsidered on a later
 * run; the app and its count surfaces read the gated `CATALOGUE` below.
 */
const SOURCE_CATALOGUE: Catalogue = buildCatalogue(
  ACTIVITY_PEAKS.filter(hasPublishedCoordinate),
  [TENSLEEP_PLACE],
  TENSLEEP_ROUTES,
);

export const ALL_PEAKS: Peak[] = SOURCE_CATALOGUE.objectives.flatMap(
  (objective) => (objective.peak ? [objective.peak] : []),
);

/** Source-level lookup, used only by audits and source-integrity tests. */
export function getSourcePeak(slug: string): Peak | undefined {
  return ALL_PEAKS.find((peak) => peak.slug === slug);
}

/** Only a summit with a positive doability verdict is shipped. */
export const CATALOGUE: Catalogue = buildCatalogue(
  ALL_PEAKS.filter((peak) => isDoabilityVerified("peak", peak.slug)),
  [TENSLEEP_PLACE],
  TENSLEEP_ROUTES,
);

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

export function getObjectivesForPlace(placeSlug: string): Objective[] {
  return CATALOGUE.objectives.filter(
    (objective) => objective.placeSlug === placeSlug,
  );
}
