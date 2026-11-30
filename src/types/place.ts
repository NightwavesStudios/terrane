/**
 * The shared place architecture.
 *
 * This is a contract, not a catalogue import. Existing peak, climbing-spot and
 * cave records keep their current loaders and pages; new disciplines can use
 * this model without forcing a mountain, trail, campsite and waterfall into the
 * same fields. A place may belong to several disciplines while remaining one
 * canonical identity.
 */

export const PLACE_DISCIPLINES = [
  "climbing",
  "mountaineering",
  "hiking",
  "camping",
  "caving",
  "water",
  "natural_landmark",
] as const;

export type PlaceDiscipline = (typeof PLACE_DISCIPLINES)[number];

export const GEOMETRY_TYPES = [
  "Point",
  "LineString",
  "Polygon",
  "MultiPolygon",
] as const;

export type GeometryType = (typeof GEOMETRY_TYPES)[number];

export type Position = [number, number] | [number, number, number];

export type PlaceGeometry =
  | { type: "Point"; coordinates: Position }
  | { type: "LineString"; coordinates: Position[] }
  | { type: "Polygon"; coordinates: Position[][] }
  | { type: "MultiPolygon"; coordinates: Position[][][] };

/** The requirements a type always needs, regardless of its discipline. */
export const PLACE_REQUIREMENTS = [
  "name",
  "geometry",
  "country",
  "source",
  "parent",
  "access_note",
  "distance",
  "elevation",
  "grade",
  "entrance_of",
  "section_of",
  "trailhead_of",
] as const;

export type PlaceRequirement = (typeof PLACE_REQUIREMENTS)[number];

/** Identity kind prevents a summit, a route and an access point from merging. */
export const PLACE_IDENTITY_KINDS = [
  "place",
  "area",
  "summit",
  "objective",
  "entrance",
  "access",
  "section",
] as const;

export type PlaceIdentityKind = (typeof PLACE_IDENTITY_KINDS)[number];

export const PLACE_RELATIONSHIPS = [
  "parent",
  "part_of",
  "summit_of",
  "entrance_of",
  "objective_at",
  "access_to",
  "section_of",
] as const;

export type PlaceRelationship = (typeof PLACE_RELATIONSHIPS)[number];

export interface PlaceParentLink {
  id: string;
  relationship: PlaceRelationship;
  /** Source that asserts this link, when one record supports it. */
  sourceId?: string;
}

/**
 * A single source. `independenceKey` is the upstream evidence lineage: copies,
 * mirrors and aggregator pages that repeat one OSM/Wikidata record share it, so
 * they never count as independent confirmation.
 */
export interface PlaceSource {
  id: string;
  publisher: string;
  url: string;
  license: string;
  recordId?: string;
  retrievedAt?: string;
  checkedAt?: string;
  independenceKey: string;
  fields?: string[];
}

export const VERIFICATION_LEVELS = [
  "unverified",
  "automated_checks",
  "source_supported",
  "independent_sources",
  "human_reviewed",
  "disputed",
] as const;

export type VerificationLevel = (typeof VERIFICATION_LEVELS)[number];

export interface PlaceVerification {
  level: VerificationLevel;
  evidenceSourceIds: string[];
  /** Publication of a new discovery record needs a named human reviewer. */
  humanReviewed: boolean;
  reviewer?: string;
  reviewedAt?: string;
  automatedChecks: string[];
  notes?: string;
}

export const PUBLICATION_STATUSES = [
  "candidate",
  "normalized",
  "checks_passed",
  "awaiting_review",
  "approved",
  "published",
  "rejected",
  "retired",
  "needs_reverification",
] as const;

export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/**
 * `human` requires a per-record review. `source_audit` accepts an official
 * register only with a named source owner, a published audit report and a
 * sampled review; it is not a claim of field verification.
 */
export const PLACE_REVIEW_MODES = ["human", "source_audit"] as const;
export type PlaceReviewMode = (typeof PLACE_REVIEW_MODES)[number];

export interface PlacePublication {
  status: PublicationStatus;
  approvedBy?: string;
  approvedAt?: string;
  reviewMode?: PlaceReviewMode;
  auditReportId?: string;
  sampleSize?: number;
  reason?: string;
}

export const ACCESS_STATUSES = [
  "unknown",
  "open",
  "restricted",
  "permit_required",
  "closed",
  "sensitive",
] as const;

export type AccessStatus = (typeof ACCESS_STATUSES)[number];

export interface PlaceAccess {
  /** Unknown is never permission; every reader must treat it as unresolved. */
  status: AccessStatus;
  summary?: string;
  sourceIds: string[];
  checkedAt?: string;
}

export interface PlaceSensitivity {
  flags: string[];
  /** Exact coordinates may be withheld even when the place is published. */
  suppressExactLocation: boolean;
  note?: string;
}

export interface PlaceFreshness {
  checkedAt?: string;
  /** The next review date, not an automatic claim that facts are still true. */
  reviewDueAt?: string;
}

export interface PlaceAttributes {
  climbing?: {
    kind?: "area" | "sub_area" | "crag" | "boulder_area" | "route";
    styles?: string[];
    gradeSystem?: string;
    grade?: string;
    pitches?: number;
    lengthM?: number;
    mountainProjectId?: string;
  };
  mountain?: {
    elevationM?: number;
    prominenceM?: number;
    summitCount?: number;
    massifId?: string;
    objectiveKinds?: (
      | "scramble"
      | "alpine_route"
      | "ridge_traverse"
      | "technical_approach"
      | "mountaineering"
    )[];
  };
  trail?: {
    systemId?: string;
    distanceKm?: number;
    ascentM?: number;
    routeType?: "loop" | "out_and_back" | "point_to_point" | "traverse";
    surface?: string;
    season?: string;
  };
  camping?: {
    kind?:
      | "campsite"
      | "campground"
      | "backcountry"
      | "dispersed"
      | "hut"
      | "shelter"
      | "bothy"
      | "overnight_stop";
    capacity?: number;
    reservation?: string;
    water?: string;
    toilet?: string;
    fee?: string;
  };
  cave?: {
    systemId?: string;
    caveType?: string;
    entranceCount?: number;
    lengthM?: number;
    depthM?: number;
    visitorTags?: string[];
  };
  water?: {
    craft?: string[];
    difficultyClass?: string;
    gradientMPerKm?: number;
    putInId?: string;
    takeOutId?: string;
    riverSectionId?: string;
  };
  naturalLandmark?: {
    featureType?: string;
    heightM?: number;
    areaHa?: number;
  };
  /** Fields the source publishes but the model does not yet type. */
  unsupported?: Record<string, string | number | boolean | null>;
}

export interface PlaceEntity {
  /** Canonical slug. Aliases never create a second identity. */
  id: string;
  name: string;
  aliases: string[];
  type: string;
  /** A mountain can be mountaineering, hiking and climbing at once. */
  disciplines: PlaceDiscipline[];
  identityKind: PlaceIdentityKind;
  geometry: PlaceGeometry;
  country?: string;
  countryCode?: string;
  regionPath: string[];
  parents: PlaceParentLink[];
  sources: PlaceSource[];
  access: PlaceAccess;
  verification: PlaceVerification;
  freshness: PlaceFreshness;
  publication: PlacePublication;
  sensitivity: PlaceSensitivity;
  attributes: PlaceAttributes;
  /** Named fields that are genuinely unknown, never silently defaulted. */
  unknownFields: string[];
}
