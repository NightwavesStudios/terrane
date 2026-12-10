import type { ActivityId } from "../types/activity";
import { spotSlices, type DisciplineSlice } from "./climbingActivities";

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
  /** The same share in whole percent, so every segment is at least 1%. */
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

/** Shares as whole percent that sum to 100 and never round a segment away. */
function wholePercents(shares: number[]): number[] {
  const exact = shares.map((share) => share * 100);
  const base = exact.map((value) => Math.floor(value));
  let rest = 100 - base.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort(
      (left, right) =>
        right.remainder - left.remainder || left.index - right.index,
    );
  for (const entry of byRemainder) {
    if (rest <= 0) break;
    base[entry.index] += 1;
    rest -= 1;
  }
  /* A discipline the source records is always drawn: a 3% wedge keeps one
     percent, and the largest wedge gives that percent back. */
  for (let index = 0; index < base.length; index += 1) {
    if (base[index] > 0) continue;
    let largest = 0;
    for (let other = 1; other < base.length; other += 1) {
      if (base[other] > base[largest]) largest = other;
    }
    if (base[largest] <= 1) continue;
    base[largest] -= 1;
    base[index] += 1;
  }
  return base;
}

/**
 * The segments of one spot's marker.
 *
 * This is the spot's own pie, unchanged: the same `spotSlices` call the place
 * page draws. No second weighting lives here, so the marker and the pie cannot
 * drift apart. Only the drawing resolution is new: shares become whole
 * percent, because a 12 px icon cannot show a tenth of a percent.
 */
export function spotMarkerSegments(
  styles: Iterable<{ id: string; count: number }>,
): MarkerSegment[] {
  const slices: DisciplineSlice[] = spotSlices(styles);
  if (!slices.length) return [];
  const percents = wholePercents(slices.map((slice) => slice.share));
  return slices.map((slice, index) => ({
    key: slice.key,
    color: spotMarkerColor(slice.key),
    weight: slice.weight,
    share: slice.share,
    percent: percents[index],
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
 * The icon id for a split marker: the disciplines in order, then their whole
 * percent, for example `spot-marker-bs/96-4`. MapLibre asks the missing-image
 * resolver for exactly this name, and the resolver draws the wedges.
 */
export function spotMarkerIconKey(segments: readonly MarkerSegment[]): string {
  const codes = segments.map((segment) => spotMarkerCode(segment.key)).join("");
  const percents = segments.map((segment) => segment.percent).join("-");
  return `${SPOT_MARKER_PREFIX}${codes}/${percents}`;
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
    cursor += segment.percent;
    return `${segment.color} ${from}% ${cursor}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}
