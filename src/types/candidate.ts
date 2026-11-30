import type { PlaceDiscipline, PlaceGeometry, PlaceSource } from "./place";

/**
 * A candidate is a staged discovery, not a catalogue place. It is never
 * searchable or publicly rendered. Production records are written only by the
 * explicit publish gate after human review.
 */
export const CANDIDATE_STATUSES = [
  "discovered",
  "normalized",
  "checks_passed",
  "awaiting_review",
  "approved",
  "published",
  "rejected",
  "retired",
  "needs_reverification",
] as const;

export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export const CANDIDATE_CONFIDENCE = ["high", "medium", "low"] as const;
export type CandidateConfidence = (typeof CANDIDATE_CONFIDENCE)[number];

export const DESTINATION_RELEVANCE = [
  "high",
  "medium",
  "low",
  "unknown",
] as const;
export type DestinationRelevance = (typeof DESTINATION_RELEVANCE)[number];

export const DUPLICATE_STATUSES = ["none", "possible", "confirmed"] as const;
export type DuplicateStatus = (typeof DUPLICATE_STATUSES)[number];

export const LICENSING_STATUSES = ["clear", "unclear", "blocked"] as const;
export type LicensingStatus = (typeof LICENSING_STATUSES)[number];

export const CANDIDATE_CHECK_STATUSES = ["pass", "warn", "fail"] as const;
export type CandidateCheckStatus = (typeof CANDIDATE_CHECK_STATUSES)[number];

export interface CandidateCheck {
  id: string;
  label: string;
  status: CandidateCheckStatus;
  detail: string;
}

export interface CandidateReview {
  decision: "approved" | "rejected" | "needs_reverification";
  reviewerId: string;
  reviewerName: string;
  note: string;
  reviewedAt: string;
}

export interface CandidatePublication {
  publishedId: string;
  publishedAt: string;
  publishedBy: string;
}

export interface CandidateEvent {
  status: CandidateStatus;
  actorId: string;
  actorName?: string;
  note?: string;
  at: string;
}

export interface Candidate {
  id: string;
  status: CandidateStatus;
  /** Proposed stable production identity; not public until publication. */
  proposedId: string;
  name: string;
  aliases: string[];
  discipline: PlaceDiscipline;
  /** A type id from the shared taxonomy, e.g. mountain or cave_entrance. */
  subtype: string;
  geometry: PlaceGeometry;
  country: string;
  countryCode?: string;
  regionPath: string[];
  parentId?: string;
  sources: PlaceSource[];
  discoverySourceId: string;
  identityConfidence: CandidateConfidence;
  locationConfidence: CandidateConfidence;
  destinationRelevance: DestinationRelevance;
  duplicateStatus: DuplicateStatus;
  sensitivityFlags: string[];
  sensitivityNote?: string;
  suppressExactLocation: boolean;
  accessSummary?: string;
  licensingStatus: LicensingStatus;
  checks: CandidateCheck[];
  /** Prioritisation aid only; it never approves a candidate. */
  score: number;
  rejectionReasons: string[];
  review?: CandidateReview;
  publication?: CandidatePublication;
  history: CandidateEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface CandidateInput {
  proposedId?: string;
  name: string;
  aliases?: string[];
  discipline: PlaceDiscipline;
  subtype: string;
  geometry: PlaceGeometry;
  country?: string;
  countryCode?: string;
  regionPath?: string[];
  parentId?: string;
  sources: PlaceSource[];
  discoverySourceId?: string;
  identityConfidence?: CandidateConfidence;
  locationConfidence?: CandidateConfidence;
  destinationRelevance?: DestinationRelevance;
  duplicateStatus?: DuplicateStatus;
  sensitivityFlags?: string[];
  sensitivityNote?: string;
  suppressExactLocation?: boolean;
  accessSummary?: string;
  licensingStatus?: LicensingStatus;
}

/** A known production identity used only for duplicate proposals. */
export interface KnownIdentity {
  id: string;
  name: string;
  country?: string;
  lat?: number;
  lon?: number;
  sourceKeys?: string[];
}
