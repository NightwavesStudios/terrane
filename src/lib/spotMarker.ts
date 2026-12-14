import {
  spotSlices,
  type ClimbingActivityId,
} from "./climbingActivities";

/**
 * The four climbing disciplines a place can record. They keep their names and
 * their order, because the place page lists them and a marker's slices follow
 * that order. They no longer have a colour each.
 */
export const CLIMBING_MARKER_DISCIPLINES = [
  "bouldering",
  "single-pitch-climbing",
  "multi-pitch-climbing",
  "ice-climbing",
] as const;

export type ClimbingMarkerDiscipline =
  (typeof CLIMBING_MARKER_DISCIPLINES)[number];

/**
 * The one climbing colour. Every climbing place draws in it, on the map and in
 * a group pie.
 */
export const CLIMBING_MARKER_COLOR = "#e39b73";

/**
 * The shades a split marker uses: the climbing colour first, then a lighter and
 * a darker one. A place with two disciplines is one marker of two slices, and a
 * place with three or four is one marker of that many slices — never one
 * marker per discipline. The shades keep the marker one colour at a glance, so
 * no legend has to name six of them; the place's page names its disciplines and
 * their shares.
 */
export const CLIMBING_MARKER_SHADES = [
  CLIMBING_MARKER_COLOR,
  "#f8dcc8",
  "#a05a32",
  "#fdf0e6",
] as const;

/** The shade of one slice of a split marker, by its position. */
export function climbingMarkerShade(index: number): string {
  return CLIMBING_MARKER_SHADES[index] ?? CLIMBING_MARKER_COLOR;
}

/**
 * The two catalogue layers beside the crags. Both keep their own colour: a
 * ferrata route and an alpine objective are their own points, not a crag, and
 * the group pie shows them beside the climbing colour.
 */
export const CLIMBING_LAYER_COLORS = {
  ferrata: "#0072b2",
  alpine: "#f0e442",
} as const;

/**
 * Caves are their own layer: one colour for a show cave or a guided cave, so a
 * cave pin never reads as a climbing pin. The caving group is separate from
 * climbing and can be switched off on its own.
 */
export const CAVING_MARKER_COLOR = "#5ec8b0";

/**
 * Biking is its own family, and the map draws it as a line rather than a pin.
 * One green for every trail and every riding area, so the shape a reader sees
 * is the only thing that differs from the other activities.
 */
export const BIKING_MARKER_COLOR = "#a3d65c";

/**
 * Water is its own family: one blue for every surf break. A break is a point,
 * so it keeps a pin; the colour alone tells it from the other activities.
 */
export const SURF_MARKER_COLOR = "#6fc3e8";

/** Short code per discipline, so a marker icon id stays a small string. */
const MARKER_CODES: Record<ClimbingMarkerDiscipline, string> = {
  bouldering: "b",
  "single-pitch-climbing": "s",
  "multi-pitch-climbing": "m",
  "ice-climbing": "i",
};

const OTHER_CODE = "x";

/** A wedge of a marker: one discipline, with its colour and its share. */
export interface MarkerSegment {
  key: ClimbingActivityId;
  color: string;
  weight: number;
  /** The spot pie's own share, in 0 to 1. */
  share: number;
  /**
   * The same share in percent, rounded once to one decimal for display. No
   * floor: a 0.25% wedge prints as 0.3%, and the drawn angle stays exact.
   */
  percent: number;
}

/**
 * The colour of one climbing activity. Every discipline answers with the one
 * climbing colour; a slice's shade comes from its position in the marker.
 */
export function spotMarkerColor(_key: string): string {
  return CLIMBING_MARKER_COLOR;
}

/** The short code the icon id uses for one activity. */
export function spotMarkerCode(key: string): string {
  return MARKER_CODES[key as ClimbingMarkerDiscipline] ?? OTHER_CODE;
}

/** One rounding at the end, in percent, for the printed legend. */
export function sharePercent(share: number): number {
  return Math.round(share * 1000) / 10;
}

/**
 * The segments of one spot's marker.
 *
 * This is the spot's own pie, unchanged: the same `spotSlices` call the place
 * page draws. No second weighting lives here, so the marker and the pie cannot
 * drift apart. The wedge geometry uses the true weight, so a 1-of-400 wedge is
 * drawn at 0.25% instead of a forced 1%. The printed percent is rounded once.
 */
export function spotMarkerSegments(
  styles: Iterable<{ id: string; count: number }>,
): MarkerSegment[] {
  return spotSlices(styles).map((slice, index) => ({
    key: slice.key,
    color: climbingMarkerShade(index),
    weight: slice.weight,
    share: slice.share,
    percent: sharePercent(slice.share),
  }));
}

/** The heaviest discipline, which is the solid colour of a one-style place. */
export function spotMarkerLead(segments: readonly MarkerSegment[]): string {
  return segments[0]?.key ?? "";
}

/** True when the marker needs more than one colour. */
export function spotMarkerIsSplit(segments: readonly MarkerSegment[]): boolean {
  return segments.length > 1;
}

/** Every generated split marker icon id starts with this. */
export const SPOT_MARKER_PREFIX = "spot-marker-";

/**
 * The icon id for a split marker: the disciplines in order, then their true
 * weights, for example `spot-marker-bs/50-2`. MapLibre asks the missing-image
 * resolver for exactly this name, and the resolver divides each weight by the
 * total, so the wedge angles are the counts themselves.
 */
export function spotMarkerIconKey(segments: readonly MarkerSegment[]): string {
  const codes = segments.map((segment) => spotMarkerCode(segment.key)).join("");
  const weights = segments.map((segment) => segment.weight).join("-");
  return `${SPOT_MARKER_PREFIX}${codes}/${weights}`;
}

/**
 * A CSS background that paints the same segments: one solid colour for one
 * discipline, and the same wedges, in the same share and the same order, for
 * more than one. The place card and the place page use this, so both agree
 * with the marker on the map.
 */
export function spotMarkerBackground(
  segments: readonly MarkerSegment[],
): string {
  if (!segments.length) return CLIMBING_MARKER_COLOR;
  if (segments.length === 1) return segments[0].color;
  let cursor = 0;
  const stops = segments.map((segment) => {
    const from = cursor;
    cursor += segment.share * 100;
    return `${segment.color} ${Number(from.toFixed(4))}% ${Number(cursor.toFixed(4))}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}
