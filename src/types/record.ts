export type DatePrecision = "day" | "month" | "year";
export type TripSource = "manual" | "backfill";
export type PeakOutcome = "summit" | "attempt" | "traverse";

/** How a listed route went. A repeat still completes the list member. */
export type RouteOutcome = "sent" | "attempt" | "repeat";

/**
 * How a climb was done. This is personal record data, not a sourced fact about
 * the mountain; the same summit can be a walk or a mountaineering day.
 */
export type ClimbStyle =
  | "summit"
  | "scramble"
  | "mountaineering"
  | "trad"
  | "sport"
  | "multipitch"
  | "bigwall"
  | "ice"
  | "mixed"
  | "boulder"
  | "cave"
  /** Legacy whole-category rock style; new records choose a discipline. */
  | "rock";

export interface Profile {
  id: string;
  displayName: string;
  email: string;
  units: "metric" | "imperial";
  createdAt: string;
}

export interface TripPeak {
  slug: string;
  outcome: PeakOutcome;
}

/** A sourced catalogue route, logged from a route list. */
export interface TripObjective {
  slug: string;
  outcome: RouteOutcome;
}

/** A named climb that is not in the sourced summit catalogue. */
export interface CustomClimb {
  id: string;
  name: string;
  area?: string;
  outcome: PeakOutcome;
}

export interface NewCustomClimb {
  name: string;
  area?: string;
  outcome: PeakOutcome;
}

export interface Trip {
  id: string;
  title: string;
  date: string;
  precision: DatePrecision;
  source: TripSource;
  notes: string;
  peaks: TripPeak[];
  /** Sourced route-list members, when this trip was logged from a route list. */
  objectives?: TripObjective[];
  /** Absent on records written before styles were added; treat as summit. */
  style?: ClimbStyle;
  /** Boulder problems, crag routes, cave trips and other non-catalogue climbs. */
  customClimbs?: CustomClimb[];
  createdAt: string;
  updatedAt: string;
}

/** A catalogue location saved to a private user list. Peaks save as objectives. */
export type SavedLocationKind = "spot" | "cave" | "place";

export interface SavedLocation {
  kind: SavedLocationKind;
  slug: string;
  name: string;
}

/** Something a detail page or map preview can add to a private list. */
export interface SaveTarget {
  kind: "peak" | SavedLocationKind;
  slug: string;
  name: string;
}

export interface UserList {
  id: string;
  title: string;
  description?: string;
  /** Ordered catalogue objective slugs, peak or route. */
  objectiveSlugs: string[];
  /** Saved climbing spots, caves and places; peaks stay in objectiveSlugs. */
  locations?: SavedLocation[];
  createdAt: string;
  updatedAt: string;
}

export interface RecordState {
  profile: Profile | null;
  startedLists: string[];
  /** Edition and membership captured when a list was started. */
  listStarts: Record<string, ListStart>;
  /** Awards are permanent; deletion of a trip does not revoke one. */
  badges?: BadgeAward[];
  /** Immutable completion snapshots, one per list edition. */
  listCompletions?: ListCompletion[];
  /** Private collections of catalogue objectives; never publisher lists. */
  userLists?: UserList[];
  trips: Trip[];
}

export interface BadgeAward {
  badgeId: string;
  criteriaVersion: number;
  earnedAt: string;
  sourceTripId?: string;
}

export interface ListCompletion {
  id: string;
  listId: string;
  listVersion: string;
  edition: string;
  completedAt: string;
  /** Peak-only projection for legacy consumers. */
  peakSlugs: string[];
  /** Full membership snapshot, including route objectives. */
  memberSlugs?: string[];
  evidenceTripId?: string;
}

export interface ListStart {
  version: string;
  edition: string;
  /** Peak-only projection for legacy consumers. */
  peakSlugs: string[];
  /** Full membership snapshot, including route objectives. */
  memberSlugs?: string[];
  startedAt: string;
}

export interface NewTripInput {
  title?: string;
  date: string;
  precision: DatePrecision;
  source: TripSource;
  notes?: string;
  peakSlugs: string[];
  outcome: PeakOutcome;
  /** Per-peak outcomes for imports and multi-outcome trips. */
  peaks?: TripPeak[];
  /** Sourced route-list outcomes, kept separate from summit outcomes. */
  objectives?: TripObjective[];
  style?: ClimbStyle;
  customClimbs?: NewCustomClimb[];
}

export interface ListProgress {
  listId: string;
  total: number;
  completed: number;
  remaining: number;
  percent: number;
  completedSlugs: Set<string>;
  started: boolean;
}
