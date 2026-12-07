import type { Peak, PeakActivityId } from "./geography";

/**
 * The generalised catalogue model.
 *
 * A Place is where something is, an Objective is an activity attached to a
 * place, and an Activity records what a person actually did. The catalogue is the single source of truth for
 * peaks, objectives and list membership; the peak-shaped views in this file are
 * projections of it.
 */

export const DISCIPLINES = [
  "summit",
  "scramble",
  "mountaineering",
  "trad",
  "sport",
  "multipitch",
  "bigwall",
  "boulder",
  "ice",
  "mixed",
  "cave",
] as const;

export type Discipline = (typeof DISCIPLINES)[number];

export const PLACE_KINDS = [
  "range",
  "massif",
  "valley",
  "area",
  "crag",
  "boulder_area",
  "cave_system",
  "peak",
] as const;

export type PlaceKind = (typeof PLACE_KINDS)[number];

/** How far a place record itself is verified, not how complete its routes are. */
export const PLACE_COVERAGES = [
  "verified",
  "community",
  "stub",
  "restricted",
] as const;

export type PlaceCoverage = (typeof PLACE_COVERAGES)[number];

export const OBJECTIVE_KINDS = [
  "summit",
  "scramble",
  "route",
  "boulder_problem",
  "cave_trip",
] as const;

export type ObjectiveKind = (typeof OBJECTIVE_KINDS)[number];

export type Confidence = "high" | "medium" | "low";

export type ProvenanceKind =
  | "official"
  | "community"
  | "guidebook"
  | "access"
  | "map";

export interface Provenance {
  sourceUrl: string;
  /** A short human label for the place source hub. */
  label?: string;
  kind?: ProvenanceKind;
  license?: string;
  /** ISO date of the last verification, when one has been made. */
  verifiedAt?: string;
  confidence?: Confidence;
}

export interface Place {
  slug: string;
  name: string;
  kind: PlaceKind;
  parentSlug?: string;
  country?: string;
  region?: string;
  lat?: number;
  lon?: number;
  /** [west, south, east, north], when a boundary is known. */
  bbox?: [number, number, number, number];
  /** Empty means unknown, not "no climbing". */
  disciplines: Discipline[];
  /** How the place record is sourced; routes are covered separately by lists. */
  coverage: PlaceCoverage;
  summary?: string;
  /** Sourced, displayable facts such as a recorded climb count. */
  facts?: Record<string, string | number>;
  sources: Provenance[];
}

export interface Objective {
  slug: string;
  name: string;
  kind: ObjectiveKind;
  placeSlug: string;
  /** Empty means unknown, not "no climbing". */
  disciplines: Discipline[];
  elevationM?: number;
  /** YDS grade, when the source records one. */
  grade?: string;
  pitchCount?: number;
  lengthM?: number;
  /** The sourced peak record, present when this is a summit objective. */
  peak?: Peak;
  /** The activity a summit objective stands for. */
  activity?: PeakActivityId;
  facts?: Record<string, string | number>;
  sources: Provenance[];
}

export interface MountainListMetadata {
  id: string;
  slug: string;
  title: string;
  publisher: string;
  publisherUrl: string;
  edition: string;
  version: string;
  sourceUrl: string;
  elevationSourceUrl?: string;
  license?: string;
  description: string;
  rules: string;
  shortName?: string;
  region?: string;
  searchTerms?: string[];
}

export interface CatalogueList extends MountainListMetadata {
  /** Peak lists and route lists share progress, editions and snapshots. */
  subject: "peak" | "route";
  /** Ordered membership: the list's source of truth. */
  objectiveSlugs: string[];
  /** Objectives in membership order, derived from objectiveSlugs. */
  objectives: Objective[];
  /** Peak-shaped view in membership order; empty for route lists. */
  peaks: Peak[];
}

/** Input for a curated route list. Membership is ordered objective slugs. */
export interface RouteListSeed extends MountainListMetadata {
  subject: "route";
  objectiveSlugs: string[];
}

export interface Catalogue {
  places: Place[];
  objectives: Objective[];
  lists: CatalogueList[];
}
