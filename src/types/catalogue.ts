/**
 * The generalised catalogue model.
 *
 * A Place is where something is, an Objective is an activity attached to a
 * place, and an Activity records what a person actually did. The climbing
 * catalogue is a set of place records plus the sourced routes under them.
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
] as const;

export type Discipline = (typeof DISCIPLINES)[number];

export const PLACE_KINDS = [
  "range",
  "massif",
  "valley",
  "area",
  "crag",
  "boulder_area",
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
  "scramble",
  "route",
  "boulder_problem",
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
  /** How the place record is sourced; routes are separate objectives. */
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
  facts?: Record<string, string | number>;
  sources: Provenance[];
}

export interface Catalogue {
  places: Place[];
  objectives: Objective[];
}
