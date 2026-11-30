import type {
  PlaceGeometry,
  PlaceSource,
  VerificationLevel,
} from "./place";

/**
 * An experience is what a person can go and do. It is not a place record: it
 * references one or more canonical places, routes and access points, so a
 * mountain can support several objectives without becoming several mountains.
 *
 * A is a single destination or objective. B is an itinerary composed from A
 * records, routes, places and camps. The first release publishes A only; the B
 * fields are reserved so the model does not need a second architecture later.
 */
export const EXPERIENCE_KINDS = ["destination", "itinerary"] as const;
export type ExperienceKind = (typeof EXPERIENCE_KINDS)[number];

export const EXPERIENCE_TYPE_IDS = [
  "summit_objective",
  "summit_hike",
  "scramble",
  "alpine_route",
  "climbing_area",
  "crag",
  "bouldering_area",
  "route_objective",
  "day_hike",
  "backpacking_route",
  "campground",
  "hut",
  "waterfall",
  "gorge",
  "paddle_section",
  "cave_trip",
  "scenic_destination",
] as const;
export type ExperienceTypeId = (typeof EXPERIENCE_TYPE_IDS)[number];

export const EXPERIENCE_ACTIVITIES = [
  "hiking",
  "backpacking",
  "scrambling",
  "mountaineering",
  "rock_climbing",
  "bouldering",
  "ice_climbing",
  "camping",
  "paddling",
  "caving",
  "sightseeing",
] as const;
export type ExperienceActivity = (typeof EXPERIENCE_ACTIVITIES)[number];

export const EXPERIENCE_PLACE_KINDS = [
  "peak",
  "spot",
  "cave",
  "place",
  "trail",
  "campground",
  "hut",
  "river_section",
  "access",
  "protected_area",
] as const;
export type ExperiencePlaceKind = (typeof EXPERIENCE_PLACE_KINDS)[number];

/** A typed reference prevents a peak slug and a spot key from colliding. */
export interface ExperiencePlaceRef {
  kind: ExperiencePlaceKind;
  id: string;
  name?: string;
}

export interface ExperienceRouteRef {
  id: string;
  name?: string;
  grade?: string;
  gradeSystem?: string;
  distanceKm?: number;
}

export type ExperiencePlaceRole =
  | "primary"
  | "summit"
  | "mountain"
  | "trail"
  | "trailhead"
  | "parking"
  | "campground"
  | "crag"
  | "boulder_area"
  | "river"
  | "protected_area"
  | "cave_entrance"
  | "access";

export interface ExperienceAssociatedPlace {
  place: ExperiencePlaceRef;
  role: ExperiencePlaceRole;
}

/** A B-record member. It references a published record; it never copies it. */
export interface ExperienceSegment {
  kind: "experience" | "place" | "route" | "camp";
  id: string;
  day?: number;
  note?: string;
}

export const EXPERIENCE_PUBLICATION_STATUSES = [
  "candidate",
  "audited",
  "approved",
  "published",
  "needs_review",
  "retired",
  "suppressed",
] as const;
export type ExperiencePublicationStatus =
  (typeof EXPERIENCE_PUBLICATION_STATUSES)[number];

export const EXPERIENCE_REVIEW_MODES = ["human", "source_audit"] as const;
export type ExperienceReviewMode = (typeof EXPERIENCE_REVIEW_MODES)[number];

export interface ExperienceVerification {
  level: VerificationLevel;
  evidenceSourceIds: string[];
  reviewMode: ExperienceReviewMode;
  /** True only when a person reviewed this record, not a source-level sample. */
  humanReviewed: boolean;
  reviewer?: string;
  reviewedAt?: string;
  /** Records sampled by the source-level review, when applicable. */
  sampleSize?: number;
  auditReportId?: string;
  automatedChecks: string[];
  notes?: string;
}

export interface ExperiencePublication {
  status: ExperiencePublicationStatus;
  approvedBy?: string;
  approvedAt?: string;
  reason?: string;
}

export interface ExperienceFreshness {
  checkedAt?: string;
  reviewDueAt?: string;
}

export interface ExperienceQuality {
  destinationRelevance: "high" | "medium" | "low";
  sourceCount: number;
  hasGeometry: boolean;
  accessEvidence: boolean;
  /** Deterministic sorting aid. Never a public rating or popularity claim. */
  score: number;
}

export interface Experience {
  /** Stable experience identity; the canonical place keeps its own id. */
  id: string;
  name: string;
  kind: ExperienceKind;
  type: ExperienceTypeId;
  activities: ExperienceActivity[];
  summary?: string;

  primaryPlace?: ExperiencePlaceRef;
  associatedPlaces: ExperienceAssociatedPlace[];
  routes: ExperienceRouteRef[];
  accessPoints: ExperiencePlaceRef[];

  /** Experience geometry when it has one. A point place may not need this. */
  geometry?: PlaceGeometry;
  /** Ranking point, normally the primary place or route start. */
  location: { lat: number; lon: number };
  country?: string;
  regionPath: string[];

  sources: PlaceSource[];
  verification: ExperienceVerification;
  publication: ExperiencePublication;
  freshness: ExperienceFreshness;
  quality: ExperienceQuality;

  /** B only: ordered references. A destination has no segments. */
  segments?: ExperienceSegment[];
  days?: number;
  totalDistanceKm?: number;

  /**
   * Where the public page lives. A 1:1 climbing or cave experience reuses the
   * canonical place URL; a composite objective uses /discover/:id.
   */
  canonicalUrl: string;
  unknownFields: string[];
}

/**
 * The compact projection loaded by the discovery feed. Geometry and full
 * source records stay on the canonical place page; this is enough to rank,
 * filter and render a card.
 */
export interface ExperienceIndexEntry {
  id: string;
  name: string;
  kind: ExperienceKind;
  type: ExperienceTypeId;
  activities: ExperienceActivity[];
  lat: number;
  lon: number;
  country: string;
  region: string;
  placeKind: ExperiencePlaceKind;
  placeId: string;
  canonicalUrl: string;
  summary: string;
  quality: number;
  sourceCount: number;
  verificationLevel: VerificationLevel;
  reviewMode: ExperienceReviewMode;
  searchText: string;
}
