export type DatePrecision = "day" | "month" | "year";
export type TripSource = "manual" | "backfill";
export type PeakOutcome = "summit" | "attempt" | "traverse";

/**
 * How a climb was done. This is personal record data, not a sourced fact about
 * the mountain; the same summit can be a walk or a mountaineering day.
 */
export type ClimbStyle =
  | "summit"
  | "scramble"
  | "mountaineering"
  | "rock"
  | "ice"
  | "mixed"
  | "boulder"
  | "cave";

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
  /** Absent on records written before styles were added; treat as summit. */
  style?: ClimbStyle;
  /** Boulder problems, crag routes, cave trips and other non-catalogue climbs. */
  customClimbs?: CustomClimb[];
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
  peakSlugs: string[];
  evidenceTripId?: string;
}

export interface ListStart {
  version: string;
  edition: string;
  peakSlugs: string[];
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
