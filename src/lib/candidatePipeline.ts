import { PLACE_TYPE_BY_ID } from "../data/placeTaxonomy";
import { distanceKm } from "./geo";
import { slugify } from "./slugify";
import type {
  Candidate,
  CandidateCheck,
  CandidateEvent,
  CandidateInput,
  CandidateStatus,
  KnownIdentity,
} from "../types/candidate";
import type { PlaceEntity } from "../types/place";

export const CANDIDATE_TRANSITIONS: Record<
  CandidateStatus,
  readonly CandidateStatus[]
> = {
  discovered: ["normalized", "rejected"],
  normalized: ["checks_passed", "awaiting_review", "rejected"],
  checks_passed: ["awaiting_review", "rejected"],
  awaiting_review: ["approved", "rejected", "needs_reverification"],
  approved: ["published", "rejected", "needs_reverification"],
  published: ["needs_reverification", "retired"],
  rejected: ["needs_reverification", "retired"],
  retired: ["needs_reverification"],
  needs_reverification: ["awaiting_review", "rejected", "retired"],
};

export function canTransitionCandidate(
  from: CandidateStatus,
  to: CandidateStatus,
): boolean {
  return CANDIDATE_TRANSITIONS[from].includes(to);
}

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function uniqueAliases(name: string, aliases: string[]): string[] {
  const seen = new Set([name.toLowerCase()]);
  const result: string[] = [];
  for (const alias of aliases) {
    const cleaned = cleanName(alias);
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
    seen.add(cleaned.toLowerCase());
    result.push(cleaned);
  }
  return result;
}

function validPosition(position: [number, number] | [number, number, number]): boolean {
  return (
    position.length >= 2 &&
    Number.isFinite(position[0]) &&
    Number.isFinite(position[1]) &&
    position[0] >= -180 &&
    position[0] <= 180 &&
    position[1] >= -90 &&
    position[1] <= 90
  );
}

export function candidateGeometryIssue(candidate: Candidate): string | null {
  const geometry = candidate.geometry;
  if (geometry.type === "Point") {
    return validPosition(geometry.coordinates)
      ? null
      : "Point coordinates are outside the valid longitude/latitude range.";
  }
  if (geometry.type === "LineString") {
    return geometry.coordinates.length >= 2 &&
      geometry.coordinates.every(validPosition)
      ? null
      : "A line needs at least two valid positions.";
  }
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  if (!polygons.length) return "A polygon needs at least one ring.";
  for (const polygon of polygons) {
    for (const ring of polygon) {
      if (ring.length < 4 || !ring.every(validPosition)) {
        return "Every polygon ring needs four valid positions.";
      }
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        return "Every polygon ring must be closed.";
      }
    }
  }
  return null;
}

function sourceKeys(candidate: Candidate): string[] {
  return candidate.sources
    .map((source) => `${source.independenceKey}:${source.recordId ?? ""}`)
    .filter(Boolean);
}

/**
 * Propose duplicates; never merge. A source-record match is strong enough to
 * call confirmed, but name/coordinate proximity is only a review warning.
 */
export function findKnownMatches(
  candidate: Candidate,
  known: KnownIdentity[],
): KnownIdentity[] {
  const keys = new Set(sourceKeys(candidate));
  const point =
    candidate.geometry.type === "Point" ? candidate.geometry.coordinates : null;
  return known.filter((identity) => {
    if (
      identity.sourceKeys?.some((key) => keys.has(key)) ||
      identity.id === candidate.proposedId
    ) {
      return true;
    }
    const sameName =
      identity.name.trim().toLowerCase() === candidate.name.trim().toLowerCase();
    if (!sameName) return false;
    if (
      candidate.country &&
      identity.country &&
      identity.country.toLowerCase() !== candidate.country.toLowerCase()
    ) {
      return false;
    }
    if (
      point &&
      typeof identity.lat === "number" &&
      typeof identity.lon === "number"
    ) {
      return distanceKm(point[1], point[0], identity.lat, identity.lon) <= 5;
    }
    return Boolean(candidate.country);
  });
}

function check(
  id: string,
  label: string,
  status: CandidateCheck["status"],
  detail: string,
): CandidateCheck {
  return { id, label, status, detail };
}

export function scoreCandidate(
  candidate: Candidate,
  checks: CandidateCheck[],
  independentSources: number,
): number {
  let score = 30;
  const name = candidate.name.trim();
  if (name.length >= 4) score += 5;
  if (!/^(mount|mt|peak|hill|point|north|south|east|west)\s+\d+$/i.test(name)) {
    score += 5;
  }
  if (independentSources >= 3) score += 25;
  else if (independentSources === 2) score += 15;
  if (candidate.sources.some((source) => source.checkedAt)) score += 10;
  if (candidate.identityConfidence === "high") score += 10;
  else if (candidate.identityConfidence === "medium") score += 5;
  if (candidate.locationConfidence === "high") score += 15;
  else if (candidate.locationConfidence === "medium") score += 7;
  if (candidate.destinationRelevance === "high") score += 20;
  else if (candidate.destinationRelevance === "medium") score += 10;
  if (candidate.duplicateStatus === "possible") score -= 20;
  if (candidate.duplicateStatus === "confirmed") score -= 60;
  if (candidate.licensingStatus === "unclear") score -= 25;
  if (candidate.licensingStatus === "blocked") score -= 60;
  if (!candidate.country.trim()) score -= 20;
  if (candidate.sensitivityFlags.length) score -= 10;
  if (checks.some((entry) => entry.status === "fail")) score -= 30;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function runCandidateChecks(
  candidate: Candidate,
  known: KnownIdentity[],
): Candidate {
  const type = PLACE_TYPE_BY_ID.get(candidate.subtype);
  const matches = findKnownMatches(candidate, known);
  const sourceMatch = matches.some((identity) =>
    identity.sourceKeys?.some((key) => sourceKeys(candidate).includes(key)),
  );
  const idMatch = matches.some((identity) => identity.id === candidate.proposedId);
  const duplicateStatus: Candidate["duplicateStatus"] = sourceMatch || idMatch
    ? "confirmed"
    : matches.length
      ? "possible"
      : candidate.duplicateStatus;
  const uniqueSourceKeys = new Set(
    candidate.sources
      .map((source) => source.independenceKey.trim().toLowerCase())
      .filter(Boolean),
  );
  const independentSources = uniqueSourceKeys.size;
  const sourceIds = candidate.sources.map((source) => source.id);
  const checks: CandidateCheck[] = [
    check(
      "source_ids",
      "Source ids",
      new Set(sourceIds).size === sourceIds.length ? "pass" : "fail",
      new Set(sourceIds).size === sourceIds.length
        ? `${sourceIds.length} distinct source record(s).`
        : "Source ids must be unique.",
    ),
    check(
      "name",
      "Name and identity",
      candidate.name.trim().length >= 2 && candidate.proposedId.trim()
        ? "pass"
        : "fail",
      candidate.name.trim().length >= 2 && candidate.proposedId.trim()
        ? `Canonical name “${candidate.name.trim()}”.`
        : "A name and a stable proposed identity are required.",
    ),
    check(
      "type",
      "Type and discipline",
      type && type.family === candidate.discipline ? "pass" : "fail",
      type
        ? `${candidate.subtype} is a ${type.family} type.`
        : `Unknown type “${candidate.subtype}”.`,
    ),
    check(
      "geometry",
      "Geometry",
      candidateGeometryIssue(candidate) ? "fail" : "pass",
      candidateGeometryIssue(candidate) ?? "Geometry is a valid point, line or polygon.",
    ),
    check(
      "country",
      "Country",
      candidate.country.trim() ? "pass" : "fail",
      candidate.country.trim()
        ? `Country: ${candidate.country}.`
        : "A country is required.",
    ),
    check(
      "sources",
      "Sources",
      candidate.sources.length && independentSources
        ? "pass"
        : "fail",
      `${candidate.sources.length} source(s), ${independentSources} independent lineage(s).`,
    ),
    check(
      "independence",
      "Independent evidence",
      independentSources >= 2 ? "pass" : "warn",
      independentSources >= 2
        ? `${independentSources} independent evidence lineages.`
        : "Only one independent lineage; additional confirmation is needed for destination status.",
    ),
    check(
      "checked",
      "Source checked",
      candidate.sources.some((source) => source.checkedAt) ? "pass" : "warn",
      candidate.sources.some((source) => source.checkedAt)
        ? "At least one source has a checked date."
        : "No source has a checked date.",
    ),
    check(
      "licence",
      "Licensing",
      candidate.licensingStatus === "clear"
        ? "pass"
        : candidate.licensingStatus === "unclear"
          ? "warn"
          : "fail",
      candidate.licensingStatus === "clear"
        ? "Reuse is cleared by the recorded licence."
        : candidate.licensingStatus === "unclear"
          ? "Licence needs review before publication."
          : "Licensing blocks publication.",
    ),
    check(
      "duplicate",
      "Duplicate identity",
      duplicateStatus === "confirmed"
        ? "fail"
        : duplicateStatus === "possible"
          ? "warn"
          : "pass",
      duplicateStatus === "confirmed"
        ? "A known production identity or source record matches this candidate."
        : duplicateStatus === "possible"
          ? "Possible duplicate by name or location; compare before approval."
          : "No existing identity matched.",
    ),
    check(
      "sensitivity",
      "Sensitivity",
      candidate.sensitivityFlags.length ? "warn" : "pass",
      candidate.sensitivityFlags.length
        ? `Flags: ${candidate.sensitivityFlags.join(", ")}. A suppression note is required.`
        : "No sensitivity flag is recorded.",
    ),
  ];

  const rejectionReasons = checks
    .filter((entry) => entry.status === "fail")
    .map((entry) => entry.detail);
  const score = scoreCandidate(
    { ...candidate, duplicateStatus, licensingStatus: candidate.licensingStatus },
    checks,
    independentSources,
  );
  const status = rejectionReasons.length ? "rejected" : "checks_passed";
  const at = new Date().toISOString();
  return {
    ...candidate,
    duplicateStatus,
    checks,
    score,
    rejectionReasons,
    status,
    history: [
      ...candidate.history,
      event(
        status,
        "pipeline",
        "Validation pipeline",
        rejectionReasons.length
          ? `Automated checks failed: ${rejectionReasons.join(" ")}`
          : "Automated checks passed.",
        at,
      ),
    ],
    updatedAt: at,
  };
}

/** Build the discovery record; normalization and checks are separate stages. */
export function buildCandidate(
  input: CandidateInput,
  id: string,
  now = new Date(),
): Candidate {
  const at = now.toISOString();
  const name = cleanName(input.name);
  const proposedId = input.proposedId?.trim() || slugify(name);
  const sources = input.sources.map((source) => ({
    ...source,
    publisher: source.publisher.trim(),
    url: source.url.trim(),
    license: source.license.trim(),
    independenceKey: source.independenceKey.trim(),
  }));
  const discoverySourceId =
    input.discoverySourceId ?? sources[0]?.id ?? "unknown";
  return {
    id,
    status: "discovered",
    proposedId,
    name,
    aliases: uniqueAliases(name, input.aliases ?? []),
    discipline: input.discipline,
    subtype: input.subtype.trim(),
    geometry: input.geometry,
    country: input.country?.trim() ?? "",
    countryCode: input.countryCode?.trim().toUpperCase(),
    regionPath: (input.regionPath ?? []).map(cleanName).filter(Boolean),
    parentId: input.parentId?.trim() || undefined,
    sources,
    discoverySourceId,
    identityConfidence: input.identityConfidence ?? "low",
    locationConfidence: input.locationConfidence ?? "low",
    destinationRelevance: input.destinationRelevance ?? "unknown",
    duplicateStatus: input.duplicateStatus ?? "none",
    sensitivityFlags: input.sensitivityFlags ?? [],
    sensitivityNote: input.sensitivityNote?.trim(),
    suppressExactLocation: Boolean(input.suppressExactLocation),
    accessSummary: input.accessSummary?.trim(),
    licensingStatus: input.licensingStatus ?? "unclear",
    checks: [],
    score: 0,
    rejectionReasons: [],
    history: [
      {
        status: "discovered",
        actorId: "pipeline",
        actorName: "Discovery pipeline",
        note: `Discovered from ${discoverySourceId}.`,
        at,
      },
    ],
    createdAt: at,
    updatedAt: at,
  };
}

function event(
  status: CandidateStatus,
  actorId: string,
  actorName: string | undefined,
  note: string,
  at: string,
): CandidateEvent {
  return { status, actorId, actorName, note, at };
}

export function normalizeCandidate(candidate: Candidate): Candidate {
  const at = new Date().toISOString();
  const name = cleanName(candidate.name);
  return {
    ...candidate,
    status: "normalized",
    name,
    proposedId: candidate.proposedId || slugify(name),
    aliases: uniqueAliases(name, candidate.aliases),
    country: candidate.country.trim(),
    regionPath: candidate.regionPath.map(cleanName).filter(Boolean),
    sources: candidate.sources.map((source) => ({
      ...source,
      publisher: source.publisher.trim(),
      url: source.url.trim(),
      license: source.license.trim(),
      independenceKey: source.independenceKey.trim(),
    })),
    history: [
      ...candidate.history,
      event(
        "normalized",
        "pipeline",
        "Normalization pipeline",
        "Names, coordinates, type, sources and hierarchy normalized.",
        at,
      ),
    ],
    updatedAt: at,
  };
}

/** Move a passing candidate into the human queue. */
export function queueCandidate(candidate: Candidate): Candidate {
  if (!canTransitionCandidate(candidate.status, "awaiting_review")) {
    return candidate;
  }
  const at = new Date().toISOString();
  return {
    ...candidate,
    status: "awaiting_review",
    history: [
      ...candidate.history,
      event(
        "awaiting_review",
        "pipeline",
        "Validation pipeline",
        "Automated checks passed; human review required.",
        at,
      ),
    ],
    updatedAt: at,
  };
}

export function candidatePublicationIssues(candidate: Candidate): string[] {
  const issues: string[] = [];
  if (candidate.status !== "approved") {
    issues.push("Only an approved candidate can be published.");
  }
  if (candidate.review?.decision !== "approved") {
    issues.push("A named reviewer must approve the candidate first.");
  }
  if (candidate.checks.some((entry) => entry.status === "fail")) {
    issues.push("A failing automated check is still present.");
  }
  if (candidate.rejectionReasons.length) {
    issues.push("The candidate has unresolved rejection reasons.");
  }
  if (candidate.licensingStatus !== "clear") {
    issues.push("Licensing must be clear before publication.");
  }
  if (candidate.duplicateStatus === "confirmed") {
    issues.push("A confirmed duplicate cannot be published.");
  }
  if (!candidate.sources.some((source) => source.checkedAt)) {
    issues.push("At least one source needs a checked date.");
  }
  if (candidate.sensitivityFlags.length && !candidate.sensitivityNote?.trim()) {
    issues.push("A sensitive candidate needs a suppression note.");
  }
  return issues;
}

/** Convert an approved candidate into the internal published projection. */
export function candidateToPlace(
  candidate: Candidate,
  publishedId = candidate.proposedId,
): PlaceEntity {
  const plan = candidateToPlacePlan(candidate, publishedId);
  return plan.place;
}

function candidateToPlacePlan(
  candidate: Candidate,
  publishedId: string,
): { place: PlaceEntity } {
  const type = PLACE_TYPE_BY_ID.get(candidate.subtype);
  return {
    place: {
      id: publishedId,
      name: candidate.name,
      aliases: candidate.aliases,
      type: candidate.subtype,
      disciplines: [candidate.discipline],
      identityKind: type?.identityKind ?? "place",
      geometry: candidate.geometry,
      country: candidate.country || undefined,
      countryCode: candidate.countryCode,
      regionPath: candidate.regionPath,
      parents: candidate.parentId
        ? [{ id: candidate.parentId, relationship: "parent" }]
        : [],
      sources: candidate.sources,
      access: {
        status: candidate.sensitivityFlags.length ? "sensitive" : "unknown",
        summary:
          candidate.accessSummary ||
          "Access has not been established; an unknown status is not permission.",
        sourceIds: candidate.sources.map((source) => source.id),
        checkedAt: candidate.sources.find((source) => source.checkedAt)?.checkedAt,
      },
      verification: {
        level: "human_reviewed",
        evidenceSourceIds: candidate.sources.map((source) => source.id),
        humanReviewed: true,
        reviewer: candidate.review?.reviewerName,
        reviewedAt: candidate.review?.reviewedAt,
        automatedChecks: candidate.checks
          .filter((entry) => entry.status === "pass")
          .map((entry) => entry.id),
      },
      freshness: {
        checkedAt: candidate.sources.find((source) => source.checkedAt)?.checkedAt,
      },
      publication: {
        status: "published",
        approvedBy: candidate.review?.reviewerName,
        approvedAt: candidate.review?.reviewedAt,
        reason: "Approved through the candidate review queue.",
      },
      sensitivity: {
        flags: candidate.sensitivityFlags,
        suppressExactLocation: candidate.suppressExactLocation,
        note: candidate.sensitivityNote,
      },
      attributes: {},
      unknownFields: type?.requires.filter((requirement) =>
        ["elevation", "grade", "distance"].includes(requirement),
      ) ?? [],
    },
  };
}
