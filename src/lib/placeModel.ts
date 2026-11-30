import { PLACE_TYPE_BY_ID } from "../data/placeTaxonomy";
import {
  PUBLICATION_STATUSES,
  type PlaceEntity,
  type PlaceGeometry,
  type PlaceRequirement,
  type PlaceSource,
  type PublicationStatus,
} from "../types/place";

export interface PlaceValidationIssue {
  code: string;
  field: string;
  message: string;
}

/**
 * Status changes are explicit. In particular there is no candidate → published
 * edge: a discovery record cannot skip normalization, checks, human review and
 * approval.
 */
export const PLACE_PUBLICATION_TRANSITIONS: Record<
  PublicationStatus,
  readonly PublicationStatus[]
> = {
  candidate: ["normalized", "rejected"],
  normalized: ["checks_passed", "awaiting_review", "rejected"],
  checks_passed: ["awaiting_review", "rejected"],
  awaiting_review: ["approved", "rejected", "needs_reverification"],
  approved: ["published", "rejected", "needs_reverification"],
  published: ["needs_reverification", "retired"],
  rejected: ["needs_reverification"],
  retired: ["needs_reverification"],
  needs_reverification: ["awaiting_review", "rejected", "retired"],
};

export function canTransitionPublication(
  from: PublicationStatus,
  to: PublicationStatus,
): boolean {
  return PLACE_PUBLICATION_TRANSITIONS[from].includes(to);
}

/**
 * The same upstream record republished by a mirror is not independent
 * confirmation. Empty keys are ignored rather than counted as fresh evidence.
 */
export function independentSourceCount(sources: PlaceSource[]): number {
  return new Set(
    sources
      .map((source) => source.independenceKey.trim().toLowerCase())
      .filter(Boolean),
  ).size;
}

function validPosition([lon, lat]: [number, number] | [number, number, number]): boolean {
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= -180 &&
    lon <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

function geometryProblems(
  geometry: PlaceGeometry,
): PlaceValidationIssue[] {
  const issues: PlaceValidationIssue[] = [];
  if (geometry.type === "Point") {
    if (!validPosition(geometry.coordinates)) {
      issues.push({
        code: "invalid_geometry",
        field: "geometry",
        message: "Point coordinates must be finite longitude/latitude values.",
      });
    }
    return issues;
  }

  if (geometry.type === "LineString") {
    if (
      geometry.coordinates.length < 2 ||
      !geometry.coordinates.every(validPosition)
    ) {
      issues.push({
        code: "invalid_geometry",
        field: "geometry",
        message: "A line needs at least two valid positions.",
      });
    }
    return issues;
  }

  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.coordinates;
  if (!polygons.length) {
    issues.push({
      code: "invalid_geometry",
      field: "geometry",
      message: "A polygon geometry needs at least one ring.",
    });
    return issues;
  }
  for (const polygon of polygons) {
    for (const ring of polygon) {
      if (ring.length < 4 || !ring.every(validPosition)) {
        issues.push({
          code: "invalid_geometry",
          field: "geometry",
          message: "Every polygon ring needs four valid positions.",
        });
        return issues;
      }
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        issues.push({
          code: "unclosed_ring",
          field: "geometry",
          message: "Every polygon ring must be closed.",
        });
        return issues;
      }
    }
  }
  return issues;
}

function hasRequirement(place: PlaceEntity, requirement: PlaceRequirement): boolean {
  switch (requirement) {
    case "name":
      return Boolean(place.name.trim());
    case "geometry":
      return Boolean(place.geometry);
    case "country":
      return Boolean(place.country?.trim());
    case "source":
      return place.sources.length > 0;
    case "parent":
      return place.parents.length > 0;
    case "access_note":
      return Boolean(place.access.summary?.trim());
    case "distance":
      return (
        Number.isFinite(place.attributes.trail?.distanceKm) ||
        Number.isFinite(place.attributes.water?.gradientMPerKm)
      );
    case "elevation":
      return Number.isFinite(place.attributes.mountain?.elevationM);
    case "grade":
      return Boolean(
        place.attributes.climbing?.grade ||
          place.attributes.water?.difficultyClass,
      );
    case "entrance_of":
      return place.parents.some((parent) => parent.relationship === "entrance_of");
    case "section_of":
      return place.parents.some((parent) => parent.relationship === "section_of");
    case "trailhead_of":
      return place.parents.some(
        (parent) => parent.relationship === "access_to",
      );
    default:
      return false;
  }
}

export function validatePlace(place: PlaceEntity): PlaceValidationIssue[] {
  const issues: PlaceValidationIssue[] = [];
  const type = PLACE_TYPE_BY_ID.get(place.type);

  if (!place.id.trim()) {
    issues.push({
      code: "missing_id",
      field: "id",
      message: "A canonical place id is required.",
    });
  }
  if (!place.name.trim()) {
    issues.push({
      code: "missing_name",
      field: "name",
      message: "A published place needs a name.",
    });
  }
  if (!type) {
    issues.push({
      code: "unknown_type",
      field: "type",
      message: `Unknown place type “${place.type}”.`,
    });
  } else if (!place.disciplines.includes(type.family)) {
    issues.push({
      code: "type_discipline_mismatch",
      field: "disciplines",
      message: `${place.type} belongs to ${type.family}.`,
    });
  }
  if (!place.disciplines.length) {
    issues.push({
      code: "missing_discipline",
      field: "disciplines",
      message: "At least one discipline is required.",
    });
  }

  issues.push(...geometryProblems(place.geometry));

  if (place.parents.some((parent) => parent.id === place.id)) {
    issues.push({
      code: "self_parent",
      field: "parents",
      message: "A place cannot be its own parent.",
    });
  }

  const sourceIds = new Set<string>();
  for (const source of place.sources) {
    if (sourceIds.has(source.id)) {
      issues.push({
        code: "duplicate_source",
        field: "sources",
        message: `Source id “${source.id}” is repeated.`,
      });
    }
    sourceIds.add(source.id);
    if (!source.url.trim() || !source.license.trim() || !source.independenceKey.trim()) {
      issues.push({
        code: "incomplete_source",
        field: "sources",
        message: `Source “${source.id}” needs a URL, licence and independence key.`,
      });
    }
  }

  for (const evidenceId of place.verification.evidenceSourceIds) {
    if (!sourceIds.has(evidenceId)) {
      issues.push({
        code: "unknown_evidence_source",
        field: "verification.evidenceSourceIds",
        message: `Evidence source “${evidenceId}” is not in the source list.`,
      });
    }
  }

  if (type) {
    for (const requirement of type.requires) {
      if (!hasRequirement(place, requirement)) {
        issues.push({
          code: "missing_required_field",
          field: requirement,
          message: `${type.label} requires ${requirement.replaceAll("_", " ")}.`,
        });
      }
    }
  }

  if (place.publication.status === "published") {
    const reviewMode = place.publication.reviewMode ?? "human";
    if (reviewMode === "human" && !place.verification.humanReviewed) {
      issues.push({
        code: "publication_requires_review",
        field: "verification.humanReviewed",
        message: "A new discovery record cannot be published without human review.",
      });
    }
    if (reviewMode === "source_audit") {
      if (!place.publication.approvedBy?.trim()) {
        issues.push({
          code: "publication_requires_source_owner",
          field: "publication.approvedBy",
          message: "A source-audited publication needs a named source owner.",
        });
      }
      if (!place.publication.auditReportId?.trim()) {
        issues.push({
          code: "publication_requires_audit_report",
          field: "publication.auditReportId",
          message: "A source-audited publication needs a published audit report id.",
        });
      }
      if ((place.publication.sampleSize ?? 0) < 25) {
        issues.push({
          code: "publication_requires_sample",
          field: "publication.sampleSize",
          message: "A source-audited publication needs at least a 25-record sample.",
        });
      }
    }
    if (
      place.verification.level === "unverified" ||
      place.verification.level === "disputed"
    ) {
      issues.push({
        code: "publication_requires_verification",
        field: "verification.level",
        message: "A published place cannot be unverified or disputed.",
      });
    }
    if (!place.sources.some((source) => source.checkedAt)) {
      issues.push({
        code: "publication_requires_checked_source",
        field: "sources.checkedAt",
        message: "A published place needs at least one source with a checked date.",
      });
    }
  }

  if (
    place.publication.status === "published" &&
    (place.access.status === "sensitive" ||
      place.sensitivity.suppressExactLocation) &&
    !place.sensitivity.note?.trim()
  ) {
    issues.push({
      code: "sensitive_place_needs_note",
      field: "sensitivity.note",
      message: "A suppressed or sensitive place needs a stated reason.",
    });
  }

  return issues;
}

export type PlaceReviewState = "unknown" | "current" | "due" | "overdue";

/** Review dates are bookkeeping, not a claim that the underlying facts are true. */
export function placeReviewState(
  reviewDueAt: string | undefined,
  now = new Date(),
): PlaceReviewState {
  if (!reviewDueAt) return "unknown";
  const due = Date.parse(`${reviewDueAt}T00:00:00Z`);
  if (!Number.isFinite(due)) return "unknown";
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.floor((today - due) / (24 * 60 * 60 * 1000));
  if (days > 30) return "overdue";
  if (days >= 0) return "due";
  return "current";
}

export const PUBLICATION_STATUS_SET = new Set<string>(PUBLICATION_STATUSES);
