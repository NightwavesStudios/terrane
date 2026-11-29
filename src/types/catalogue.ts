import type { Peak } from "./geography";

/**
 * The generalised catalogue model.
 *
 * A Place is where something is, an Objective is a climbing experience
 * attached to a place, and the existing Trip is the Activity that records what
 * a climber actually did. The catalogue is the single source of truth for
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

export const OBJECTIVE_KINDS = [
  "summit",
  "scramble",
  "route",
  "boulder_problem",
  "cave_trip",
] as const;

export type ObjectiveKind = (typeof OBJECTIVE_KINDS)[number];

export type Confidence = "high" | "medium" | "low";

export interface Provenance {
  sourceUrl: string;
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
  /** The sourced peak record, present when this is a summit objective. */
  peak?: Peak;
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
  /** Ordered membership: the list's source of truth. */
  objectiveSlugs: string[];
  /** Objectives in membership order, derived from objectiveSlugs. */
  objectives: Objective[];
  /** Peak-shaped view in membership order, derived from objectives. */
  peaks: Peak[];
}

export interface Catalogue {
  places: Place[];
  objectives: Objective[];
  lists: CatalogueList[];
}
