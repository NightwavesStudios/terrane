import type { ActivityId } from "../types/activity";
import { spotSlices } from "./climbingActivities";

/**
 * The four climbing disciplines a map marker can paint, and their colours.
 *
 * The colours are four entries of the Okabe–Ito palette, chosen because a
 * reader with any common colour-vision deficiency can still tell them apart
 * (protanopia, deuteranopia and tritanopia are all covered by that palette).
 * They are also light enough to read on the blue-hour basemap:
 *
 *   bouldering    #e69f00  amber
 *   single-pitch  #56b4e9  sky blue
 *   multi-pitch   #009e73  green
 *   ice           #cc79a7  pink
 *
 * Anything a spot records outside these four (the source's `alpine` and `snow`
 * styles fold into the site's alpine activity) keeps the neutral climbing
 * colour, so an uncoloured wedge never pretends to be one of the four.
 */
export const CLIMBING_MARKER_DISCIPLINES = [
  "bouldering",
  "single-pitch-climbing",
  "multi-pitch-climbing",
  "ice-climbing",
] as const;

export type ClimbingMarkerDiscipline =
  (typeof CLIMBING_MARKER_DISCIPLINES)[number];

export const CLIMBING_MARKER_COLORS: Record<ClimbingMarkerDiscipline, string> = {
  bouldering: "#e69f00",
  "single-pitch-climbing": "#56b4e9",
  "multi-pitch-climbing": "#009e73",
  "ice-climbing": "#cc79a7",
};

/** The climbing category's own colour: a style outside the four, or none. */
export const CLIMBING_MARKER_FALLBACK = "#e39b73";

/**
 * The two catalogue layers beside the four spot disciplines. Both are
 * separate Okabe–Ito colours, distinct from the four above and from the
 * neutral: a ferrata route and an alpine objective never borrow a crag's
 * colour, because each is its own point.
 */
export const CLIMBING_LAYER_COLORS = {
  ferrata: "#0072b2",
  alpine: "#f0e442",
} as const;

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
  key: ActivityId;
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

/** The colour of one activity on a marker, card or pie. */
export function spotMarkerColor(key: string): string {
  return (
    CLIMBING_MARKER_COLORS[key as ClimbingMarkerDiscipline] ??
    CLIMBING_MARKER_FALLBACK
  );
}

/** The short code the icon id uses for one activity. */
export function spotMarkerCode(key: string): string {
  return MARKER_CODES[key as ClimbingMarkerDiscipline] ?? OTHER_CODE;
}

/** The colour for a code used in a generated marker icon id. */
export function spotMarkerCodeColor(code: string): string {
  const discipline = CLIMBING_MARKER_DISCIPLINES.find(
    (key) => MARKER_CODES[key] === code,
  );
  return discipline ? CLIMBING_MARKER_COLORS[discipline] : CLIMBING_MARKER_FALLBACK;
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
  return spotSlices(styles).map((slice) => ({
    key: slice.key,
    color: spotMarkerColor(slice.key),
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
  if (!segments.length) return CLIMBING_MARKER_FALLBACK;
  if (segments.length === 1) return segments[0].color;
  let cursor = 0;
  const stops = segments.map((segment) => {
    const from = cursor;
    cursor += segment.share * 100;
    return `${segment.color} ${Number(from.toFixed(4))}% ${Number(cursor.toFixed(4))}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}
