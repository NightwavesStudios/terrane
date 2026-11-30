import { EXPERIENCE_TYPE_BY_ID } from "../data/experienceTypes";
import type {
  Experience,
  ExperiencePublicationStatus,
  ExperienceReviewMode,
} from "../types/experience";
import type { PlaceGeometry } from "../types/place";
import { independentSourceCount } from "./placeModel";

export interface ExperienceValidationIssue {
  code: string;
  field: string;
  message: string;
}

/**
 * Experiences follow the same no-shortcut rule as places:
 *
 *   candidate → audited → approved → published
 *
 * There is no candidate-to-published edge. Source-audited official registers
 * still pass through an explicit approval, with a named owner, an audit report
 * and a sampled review.
 */
export const EXPERIENCE_PUBLICATION_TRANSITIONS: Record<
  ExperiencePublicationStatus,
  readonly ExperiencePublicationStatus[]
> = {
  candidate: ["audited", "suppressed"],
  audited: ["approved", "needs_review", "suppressed"],
  approved: ["published", "needs_review"],
  published: ["needs_review", "retired"],
  needs_review: ["audited", "retired", "suppressed"],
  retired: ["needs_review"],
  suppressed: ["needs_review"],
};

export function canTransitionExperience(
  from: ExperiencePublicationStatus,
  to: ExperiencePublicationStatus,
): boolean {
  return EXPERIENCE_PUBLICATION_TRANSITIONS[from].includes(to);
}

function validPosition(
  position: [number, number] | [number, number, number],
): boolean {
  return (
    Number.isFinite(position[0]) &&
    Number.isFinite(position[1]) &&
    position[0] >= -180 &&
    position[0] <= 180 &&
    position[1] >= -90 &&
    position[1] <= 90
  );
}

function geometryProblem(geometry: PlaceGeometry): string | null {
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

export function experienceIndependentSourceCount(
  experience: Experience,
): number {
  return independentSourceCount(experience.sources);
}

function issue(
  code: string,
  field: string,
  message: string,
): ExperienceValidationIssue {
  return { code, field, message };
}

/**
 * A published experience needs a real identity, a defensible location, a
 * source and a review. `human` records need a named per-record reviewer;
 * `source_audit` records need a named source owner, an audit report and a
 * sample of at least 25 records. Neither mode claims field verification.
 */
export function validateExperience(
  experience: Experience,
): ExperienceValidationIssue[] {
  const issues: ExperienceValidationIssue[] = [];
  const type = EXPERIENCE_TYPE_BY_ID.get(experience.type);

  if (!experience.id.trim()) {
    issues.push(issue("missing_id", "id", "An experience id is required."));
  }
  if (!experience.name.trim()) {
    issues.push(issue("missing_name", "name", "An experience needs a name."));
  }
  if (!type) {
    issues.push(
      issue(
        "unknown_type",
        "type",
        `Unknown experience type “${experience.type}”.`,
      ),
    );
  }
  if (!experience.activities.length) {
    issues.push(
      issue(
        "missing_activity",
        "activities",
        "At least one activity is required.",
      ),
    );
  }
  if (type) {
    const unsupported = experience.activities.filter(
      (activity) => !type.activities.includes(activity),
    );
    if (unsupported.length) {
      issues.push(
        issue(
          "activity_not_supported_by_type",
          "activities",
          `${type.label} does not support ${unsupported.join(", ")}.`,
        ),
      );
    }
  }

  if (!Number.isFinite(experience.location.lat) || !Number.isFinite(experience.location.lon)) {
    issues.push(
      issue("invalid_location", "location", "A ranking point is required."),
    );
  } else if (
    experience.location.lat < -90 ||
    experience.location.lat > 90 ||
    experience.location.lon < -180 ||
    experience.location.lon > 180
  ) {
    issues.push(
      issue(
        "invalid_location",
        "location",
        "The ranking point is outside the valid longitude/latitude range.",
      ),
    );
  }

  if (experience.geometry) {
    const problem = geometryProblem(experience.geometry);
    if (problem) issues.push(issue("invalid_geometry", "geometry", problem));
  }

  if (experience.kind === "destination" && !experience.primaryPlace) {
    issues.push(
      issue(
        "missing_primary_place",
        "primaryPlace",
        "A destination experience needs a primary place.",
      ),
    );
  }
  if (experience.kind === "itinerary") {
    if (!experience.segments || experience.segments.length < 2) {
      issues.push(
        issue(
          "incomplete_itinerary",
          "segments",
          "An itinerary needs at least two published segments.",
        ),
      );
    }
  }

  const sourceIds = new Set<string>();
  for (const source of experience.sources) {
    if (sourceIds.has(source.id)) {
      issues.push(
        issue(
          "duplicate_source",
          "sources",
          `Source id “${source.id}” is repeated.`,
        ),
      );
    }
    sourceIds.add(source.id);
    if (!source.url.trim() || !source.license.trim() || !source.independenceKey.trim()) {
      issues.push(
        issue(
          "incomplete_source",
          "sources",
          `Source “${source.id}” needs a URL, licence and independence key.`,
        ),
      );
    }
  }
  for (const evidenceId of experience.verification.evidenceSourceIds) {
    if (!sourceIds.has(evidenceId)) {
      issues.push(
        issue(
          "unknown_evidence_source",
          "verification.evidenceSourceIds",
          `Evidence source “${evidenceId}” is not in the source list.`,
        ),
      );
    }
  }

  if (experience.quality.score < 0 || experience.quality.score > 100) {
    issues.push(
      issue(
        "invalid_quality_score",
        "quality.score",
        "The quality score must stay between 0 and 100.",
      ),
    );
  }

  if (experience.publication.status === "published") {
    if (!experience.canonicalUrl.startsWith("/")) {
      issues.push(
        issue(
          "missing_canonical_url",
          "canonicalUrl",
          "A published experience needs an internal canonical URL.",
        ),
      );
    }
    if (!experience.country?.trim()) {
      issues.push(
        issue("missing_country", "country", "A published experience needs a country."),
      );
    }
    if (type && !type.active) {
      issues.push(
        issue(
          "inactive_type",
          "type",
          `${type.label} is a defined contract, not a public category yet.`,
        ),
      );
    }
    if (!experience.publication.approvedBy?.trim()) {
      issues.push(
        issue(
          "publication_requires_approval",
          "publication.approvedBy",
          "A published experience needs a named approver.",
        ),
      );
    }
    if (!experience.publication.approvedAt?.trim()) {
      issues.push(
        issue(
          "publication_requires_approval_date",
          "publication.approvedAt",
          "A published experience needs an approval date.",
        ),
      );
    }
    if (
      experience.verification.level === "unverified" ||
      experience.verification.level === "disputed"
    ) {
      issues.push(
        issue(
          "publication_requires_verification",
          "verification.level",
          "A published experience cannot be unverified or disputed.",
        ),
      );
    }
    if (!experience.sources.some((source) => source.checkedAt)) {
      issues.push(
        issue(
          "publication_requires_checked_source",
          "sources.checkedAt",
          "A published experience needs a source with a checked date.",
        ),
      );
    }

    const mode: ExperienceReviewMode = experience.verification.reviewMode;
    if (!experience.verification.reviewer?.trim()) {
      issues.push(
        issue(
          "publication_requires_reviewer",
          "verification.reviewer",
          "A published experience needs a named reviewer or source owner.",
        ),
      );
    }
    if (!experience.verification.reviewedAt?.trim()) {
      issues.push(
        issue(
          "publication_requires_review_date",
          "verification.reviewedAt",
          "A published experience needs a review date.",
        ),
      );
    }
    if (mode === "human" && !experience.verification.humanReviewed) {
      issues.push(
        issue(
          "publication_requires_human_review",
          "verification.humanReviewed",
          "A human-reviewed experience needs a named per-record review.",
        ),
      );
    }
    if (mode === "source_audit") {
      if (!experience.verification.auditReportId?.trim()) {
        issues.push(
          issue(
            "publication_requires_audit_report",
            "verification.auditReportId",
            "A source-audited experience needs a published audit report id.",
          ),
        );
      }
      if ((experience.verification.sampleSize ?? 0) < 25) {
        issues.push(
          issue(
            "publication_requires_sample",
            "verification.sampleSize",
            "A source-audited experience needs at least a 25-record sample.",
          ),
        );
      }
    }
  }

  return issues;
}

export { placeReviewState as experienceReviewState } from "./placeModel";
