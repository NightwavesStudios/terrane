import type { CandidateInput } from "../types/candidate";
import type { Peak } from "../types/geography";
import { distanceKm } from "./geo";
import { slugify } from "./slugify";

/** A normalized mountain record from a discovery source such as Wikidata. */
export interface MountainRecord {
  qid: string;
  name: string;
  country: string;
  countryCode?: string;
  lat: number;
  lon: number;
  elevationM: number;
  prominenceM: number;
  article?: string | null;
}

/** A qualified record with its deterministic identity and significance. */
export interface MountainCandidate extends MountainRecord {
  slug: string;
  significance: number;
  /** QIDs merged into this record by proximity dedupe. */
  duplicates?: string[];
}

export interface MountainRejectionCounts {
  duplicateQid: number;
  coordinate: number;
  name: number;
  country: number;
  elevationMissing: number;
  elevationInvalid: number;
  prominenceInvalid: number;
  prominenceOverElevation: number;
  existingIdentity: number;
}

export interface MountainProblem {
  qid: string;
  name: string;
  country?: string;
  elevationM?: number;
  prominenceM?: number;
  reason: string;
  existingSlug?: string;
  distanceKm?: number | null;
}

export interface MountainDiscoveryResult {
  qualified: MountainCandidate[];
  rejected: MountainRejectionCounts;
  problems: {
    noCountry: MountainProblem[];
    noElevation: MountainProblem[];
    prominenceOverElevation: MountainProblem[];
    existingIdentity: MountainProblem[];
  };
}

export interface MountainSelection {
  selected: MountainCandidate[];
  slugCollisions: number;
}

export interface MountainSelectionLimits {
  globalLimit?: number;
  totalLimit?: number;
}

export interface ExistingMountainMatch {
  reason: string;
  peak: Peak;
  distanceKm: number | null;
}

const DEFAULT_MAX_ELEVATION_M = 9000;
const DEFAULT_MIN_PROMINENCE_M = 1000;
const PROBLEM_LIMIT = 20;

/** Lower-case, accent-free name form used for comparisons, not display. */
export function normalizeMountainName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Name form without a leading Mount/Mt/Mountain, so "Mount X" and "X" can be
 * compared. This is a matching aid only; it never rewrites the published name.
 */
export function mountainBaseName(name: string): string {
  return normalizeMountainName(name).replace(/^(?:mount|mt|mountain)\s+/, "");
}

/** Parse a WKT Point, including Wikidata's optional globe URI prefix. */
export function parseWikidataPoint(value: string): {
  lat: number;
  lon: number;
} | null {
  const match = value.match(/Point\((-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)\)/);
  if (!match) return null;
  const lon = Number(match[1]);
  const lat = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  return { lat, lon };
}

function validCoordinate(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Deterministic choice between repeated rows for one QID. Prefer a record
 * whose coordinate can be used, then the stronger claim, then the lower
 * coordinate and lexical country/article. Without the final tie-break a
 * SPARQL result order could select a different border country or coordinate on
 * each run.
 */
function strongerRecord(
  record: MountainRecord,
  previous: MountainRecord,
): boolean {
  const recordHasCoordinate = validCoordinate(record.lat, record.lon);
  const previousHasCoordinate = validCoordinate(previous.lat, previous.lon);
  if (recordHasCoordinate !== previousHasCoordinate) return recordHasCoordinate;
  const recordProminence = Number.isFinite(record.prominenceM)
    ? record.prominenceM
    : -Infinity;
  const previousProminence = Number.isFinite(previous.prominenceM)
    ? previous.prominenceM
    : -Infinity;
  if (recordProminence !== previousProminence) {
    return recordProminence > previousProminence;
  }
  const recordElevation = Number.isFinite(record.elevationM)
    ? record.elevationM
    : -Infinity;
  const previousElevation = Number.isFinite(previous.elevationM)
    ? previous.elevationM
    : -Infinity;
  if (recordElevation !== previousElevation) {
    return recordElevation > previousElevation;
  }
  if (Boolean(record.article) !== Boolean(previous.article)) {
    return Boolean(record.article);
  }
  const key = (entry: MountainRecord) =>
    [
      entry.lat.toFixed(7),
      entry.lon.toFixed(7),
      entry.country,
      entry.article ?? "",
    ].join("|");
  return key(record) < key(previous);
}

/** Ranking aid only. It is not a publication decision. */
export function mountainSignificance(candidate: MountainRecord): number {
  return (
    candidate.prominenceM +
    candidate.elevationM * 0.15 +
    (candidate.article ? 250 : 0) +
    (candidate.prominenceM >= 2000 ? 250 : 0)
  );
}

export function mountainReviewPriority(
  candidate: Pick<MountainRecord, "article" | "prominenceM">,
): "high" | "medium" | "low" {
  if (candidate.article && candidate.prominenceM >= 2000) return "high";
  if (candidate.article || candidate.prominenceM >= 1500) return "medium";
  return "low";
}

function indexPeaks(peaks: readonly Peak[]) {
  const bySlug = new Map<string, Peak>();
  const byName = new Map<string, Peak[]>();
  const byBaseName = new Map<string, Peak[]>();
  for (const peak of peaks) {
    bySlug.set(peak.slug, peak);
    const name = normalizeMountainName(peak.name);
    const named = byName.get(name) ?? [];
    named.push(peak);
    byName.set(name, named);
    const base = mountainBaseName(peak.name);
    const based = byBaseName.get(base) ?? [];
    based.push(peak);
    byBaseName.set(base, based);
  }
  return { bySlug, byName, byBaseName };
}

/**
 * Match a discovery record against published peak identities.
 *
 * A canonical slug conflict is always a match because publishing under the same
 * id would collide. Name matches are only considered at the same place; the
 * same name in another country or range can be a different mountain.
 */
export function matchExistingMountain(
  candidate: Pick<MountainRecord, "name" | "lat" | "lon">,
  peaks: readonly Peak[],
  indexes?: {
    bySlug: Map<string, Peak>;
    byName: Map<string, Peak[]>;
    byBaseName: Map<string, Peak[]>;
  },
): ExistingMountainMatch | null {
  const { bySlug, byName, byBaseName } = indexes ?? indexPeaks(peaks);
  const slug = slugify(candidate.name);
  const slugMatch = bySlug.get(slug);
  if (slugMatch) {
    return {
      reason: "canonical slug already exists",
      peak: slugMatch,
      distanceKm:
        slugMatch.lat != null && slugMatch.lon != null
          ? distanceKm(candidate.lat, candidate.lon, slugMatch.lat, slugMatch.lon)
          : null,
    };
  }

  for (const peak of byName.get(normalizeMountainName(candidate.name)) ?? []) {
    const distance =
      peak.lat != null && peak.lon != null
        ? distanceKm(candidate.lat, candidate.lon, peak.lat, peak.lon)
        : null;
    if (distance === null || distance <= 10) {
      return {
        reason:
          distance === null
            ? "same name; existing peak has no coordinates"
            : "same name within 10 km",
        peak,
        distanceKm: distance,
      };
    }
  }

  for (const peak of byBaseName.get(mountainBaseName(candidate.name)) ?? []) {
    if (peak.lat == null || peak.lon == null) continue;
    const distance = distanceKm(candidate.lat, candidate.lon, peak.lat, peak.lon);
    if (distance <= 5) {
      return {
        reason: "same base name within 5 km",
        peak,
        distanceKm: distance,
      };
    }
  }

  for (const peak of peaks) {
    if (peak.lat == null || peak.lon == null) continue;
    const distance = distanceKm(candidate.lat, candidate.lon, peak.lat, peak.lon);
    if (distance <= 1) {
      return {
        reason: "existing peak within 1 km",
        peak,
        distanceKm: distance,
      };
    }
  }

  return null;
}

function problem(candidate: MountainRecord, reason: string): MountainProblem {
  return {
    qid: candidate.qid,
    name: candidate.name,
    country: candidate.country || undefined,
    elevationM: candidate.elevationM,
    prominenceM: candidate.prominenceM,
    reason,
  };
}

/**
 * Apply evidence minimums and reject identities that are already published.
 * This is deliberately conservative: it removes invalid or colliding records
 * rather than guessing a fix. It does not approve anything.
 */
export function qualifyMountainRecords(
  records: readonly MountainRecord[],
  peaks: readonly Peak[],
  options: {
    minimumProminenceM?: number;
    maximumElevationM?: number;
  } = {},
): MountainDiscoveryResult {
  const minimumProminence =
    options.minimumProminenceM ?? DEFAULT_MIN_PROMINENCE_M;
  const maximumElevation = options.maximumElevationM ?? DEFAULT_MAX_ELEVATION_M;
  const rejected: MountainRejectionCounts = {
    duplicateQid: 0,
    coordinate: 0,
    name: 0,
    country: 0,
    elevationMissing: 0,
    elevationInvalid: 0,
    prominenceInvalid: 0,
    prominenceOverElevation: 0,
    existingIdentity: 0,
  };
  const problems: MountainDiscoveryResult["problems"] = {
    noCountry: [],
    noElevation: [],
    prominenceOverElevation: [],
    existingIdentity: [],
  };
  const addProblem = (
    bucket: MountainProblem[],
    candidate: MountainRecord,
    reason: string,
    match?: ExistingMountainMatch,
  ) => {
    if (bucket.length >= PROBLEM_LIMIT) return;
    bucket.push({
      ...problem(candidate, reason),
      existingSlug: match?.peak.slug,
      distanceKm:
        match?.distanceKm === null || match?.distanceKm === undefined
          ? match?.distanceKm
          : Number(match.distanceKm.toFixed(2)),
    });
  };

  // Several SPARQL rows can describe the same item (for example, different
  // coordinates or country statements). Keep the strongest record per QID.
  const byQid = new Map<string, MountainRecord>();
  for (const record of records) {
    if (!record.qid) continue;
    const previous = byQid.get(record.qid);
    if (!previous) {
      byQid.set(record.qid, record);
      continue;
    }
    rejected.duplicateQid += 1;
    if (strongerRecord(record, previous)) {
      byQid.set(record.qid, record);
    }
  }

  const indexes = indexPeaks(peaks);
  const qualified: MountainCandidate[] = [];
  for (const record of byQid.values()) {
    if (!validCoordinate(record.lat, record.lon)) {
      rejected.coordinate += 1;
      continue;
    }
    if (!record.name.trim()) {
      rejected.name += 1;
      continue;
    }
    if (!record.country.trim()) {
      rejected.country += 1;
      addProblem(problems.noCountry, record, "no country");
      continue;
    }
    if (!Number.isFinite(record.elevationM)) {
      rejected.elevationMissing += 1;
      addProblem(problems.noElevation, record, "no elevation");
      continue;
    }
    if (record.elevationM <= 0 || record.elevationM > maximumElevation) {
      rejected.elevationInvalid += 1;
      continue;
    }
    if (
      !Number.isFinite(record.prominenceM) ||
      record.prominenceM < minimumProminence ||
      record.prominenceM > maximumElevation
    ) {
      rejected.prominenceInvalid += 1;
      continue;
    }
    if (record.prominenceM > record.elevationM + 1) {
      rejected.prominenceOverElevation += 1;
      addProblem(
        problems.prominenceOverElevation,
        record,
        "prominence exceeds elevation",
      );
      continue;
    }
    const match = matchExistingMountain(record, peaks, indexes);
    if (match) {
      rejected.existingIdentity += 1;
      addProblem(
        problems.existingIdentity,
        record,
        match.reason,
        match,
      );
      continue;
    }
    qualified.push({
      ...record,
      name: record.name.trim(),
      country: record.country.trim(),
      slug: slugify(record.name),
      significance: mountainSignificance(record),
    });
  }

  return { qualified, rejected, problems };
}

/**
 * Collapse the same physical summit represented by more than one discovery
 * item. The 0.02 degree bucket is about 2 km; the name and country must agree.
 */
export function dedupeMountains(
  candidates: readonly MountainCandidate[],
): MountainCandidate[] {
  const sorted = [...candidates].sort(
    (left, right) =>
      right.significance - left.significance ||
      left.qid.localeCompare(right.qid),
  );
  const byPlace = new Map<string, MountainCandidate>();
  for (const candidate of sorted) {
    const key = [
      normalizeMountainName(candidate.name),
      candidate.country.toLowerCase(),
      candidate.lat.toFixed(2),
      candidate.lon.toFixed(2),
    ].join("|");
    const existing = byPlace.get(key);
    if (existing) {
      const duplicates = existing.duplicates ?? [];
      duplicates.push(candidate.qid);
      existing.duplicates = duplicates;
      continue;
    }
    byPlace.set(key, { ...candidate });
  }
  return [...byPlace.values()].sort(
    (left, right) =>
      right.significance - left.significance ||
      left.qid.localeCompare(right.qid),
  );
}

/**
 * Build a bounded review shortlist. The global top list preserves the most
 * significant discoveries; the country pass prevents the shortlist from being
 * only one region. A slug collision is skipped rather than silently renamed.
 */
export function selectMountainCandidates(
  candidates: readonly MountainCandidate[],
  limits: MountainSelectionLimits = {},
): MountainSelection {
  const globalLimit = limits.globalLimit ?? 250;
  const totalLimit = limits.totalLimit ?? 350;
  const selected: MountainCandidate[] = [];
  const selectedQids = new Set<string>();
  const selectedSlugs = new Set<string>();
  const blockedSlugs = new Set<string>();
  const selectedCountries = new Set<string>();
  let slugCollisions = 0;

  const choose = (candidate: MountainCandidate): boolean => {
    if (selectedQids.has(candidate.qid) || selected.length >= totalLimit) {
      return false;
    }
    if (blockedSlugs.has(candidate.slug)) return false;
    if (selectedSlugs.has(candidate.slug)) {
      blockedSlugs.add(candidate.slug);
      slugCollisions += 1;
      return false;
    }
    selected.push(candidate);
    selectedQids.add(candidate.qid);
    selectedSlugs.add(candidate.slug);
    selectedCountries.add(candidate.country);
    return true;
  };

  const sorted = [...candidates].sort(
    (left, right) =>
      right.significance - left.significance ||
      left.qid.localeCompare(right.qid),
  );
  for (const candidate of sorted.slice(0, globalLimit)) choose(candidate);

  const byCountry = new Map<string, MountainCandidate>();
  for (const candidate of sorted) {
    if (selectedCountries.has(candidate.country)) continue;
    const current = byCountry.get(candidate.country);
    if (!current || candidate.significance > current.significance) {
      byCountry.set(candidate.country, candidate);
    }
  }
  for (const candidate of [...byCountry.values()].sort(
    (left, right) =>
      right.significance - left.significance ||
      left.qid.localeCompare(right.qid),
  )) {
    if (selected.length >= totalLimit) break;
    choose(candidate);
  }

  for (const candidate of sorted) {
    if (selected.length >= totalLimit) break;
    choose(candidate);
  }

  return { selected, slugCollisions };
}

/**
 * Create the candidate-pipeline input. Wikidata and the English Wikipedia page
 * share one independence lineage: Wikipedia is supporting context for the same
 * item, not a second, independent source.
 */
export function mountainCandidateInput(
  candidate: MountainCandidate,
  checkedAt: string,
): CandidateInput {
  const sources: CandidateInput["sources"] = [
    {
      id: "wikidata",
      publisher: "Wikidata",
      url: `https://www.wikidata.org/wiki/${candidate.qid}`,
      license: "CC0-1.0",
      recordId: candidate.qid,
      checkedAt,
      independenceKey: `wikidata:${candidate.qid}`,
    },
  ];
  if (candidate.article) {
    sources.push({
      id: "wikipedia",
      publisher: "English Wikipedia",
      url: candidate.article,
      license: "CC-BY-SA-4.0",
      recordId: candidate.article.split("/").pop(),
      checkedAt,
      independenceKey: `wikidata:${candidate.qid}`,
    });
  }
  return {
    name: candidate.name,
    aliases: [],
    discipline: "mountaineering",
    subtype: "mountain",
    geometry: {
      type: "Point",
      coordinates: [candidate.lon, candidate.lat],
    },
    country: candidate.country,
    countryCode: candidate.countryCode,
    sources,
    discoverySourceId: "wikidata",
    identityConfidence:
      candidate.article && candidate.prominenceM >= 1500 ? "high" : "medium",
    locationConfidence: "high",
    destinationRelevance:
      candidate.prominenceM >= 2000 || candidate.article ? "high" : "medium",
    licensingStatus: "clear",
    accessSummary:
      "Access, closures, permits and conditions were not assessed by this discovery pass.",
    sensitivityFlags: [],
    suppressExactLocation: false,
  };
}
