import type { ClimbStyle } from "../types/record";

export type ClimbStyleFamily =
  | "mountain"
  | "rock"
  | "bouldering"
  | "ice"
  | "caving";

export interface ClimbStyleMeta {
  id: ClimbStyle;
  label: string;
  summary: string;
  /** The success label for this style: Summited, Sent or Through. */
  successLabel: string;
  /** The picker category; a style is still one exact choice. */
  family: ClimbStyleFamily;
  /** Old records may carry the whole-category Rock style. */
  legacy?: boolean;
}

/**
 * The styles a climb can take. This is a record of what the climber did, not a
 * sourced claim about a mountain: the same summit can be a walk, a scramble or
 * a mountaineering day. The sourced catalogue is summit objectives plus one
 * editorial route list; trip style remains personal record data.
 *
 * The families keep the old Mountain/Rock categories, while the Rock family
 * now names the discipline instead of treating all rock climbing as one type.
 */
export const CLIMB_STYLES: ClimbStyleMeta[] = [
  {
    id: "summit",
    label: "Summit",
    summary: "A walk-up or non-technical ascent to a summit.",
    successLabel: "Summited",
    family: "mountain",
  },
  {
    id: "scramble",
    label: "Scramble",
    summary: "Hands-on ground, easy rock steps or a short rope.",
    successLabel: "Summited",
    family: "mountain",
  },
  {
    id: "mountaineering",
    label: "Mountaineering",
    summary: "Snow, ice, glacier or alpine ground.",
    successLabel: "Summited",
    family: "mountain",
  },
  {
    id: "trad",
    label: "Trad",
    summary: "Gear placements and natural protection on a lead.",
    successLabel: "Sent",
    family: "rock",
  },
  {
    id: "sport",
    label: "Sport",
    summary: "Bolted routes and sport crags.",
    successLabel: "Sent",
    family: "rock",
  },
  {
    id: "multipitch",
    label: "Multipitch",
    summary: "A route climbed in more than one pitch.",
    successLabel: "Sent",
    family: "rock",
  },
  {
    id: "bigwall",
    label: "Big wall",
    summary: "Aid or free climbing on a wall that takes most of a day.",
    successLabel: "Sent",
    family: "rock",
  },
  {
    id: "ice",
    label: "Ice",
    summary: "Ice routes and frozen ground.",
    successLabel: "Sent",
    family: "ice",
  },
  {
    id: "mixed",
    label: "Mixed",
    summary: "Rock and ice in one line.",
    successLabel: "Sent",
    family: "ice",
  },
  {
    id: "boulder",
    label: "Boulder",
    summary: "Boulder problems, pads and short efforts.",
    successLabel: "Sent",
    family: "bouldering",
  },
  {
    id: "cave",
    label: "Cave",
    summary: "Cave trips and underground routes.",
    successLabel: "Through",
    family: "caving",
  },
  {
    id: "rock",
    label: "Rock",
    summary: "A rock route or crag day without a recorded discipline.",
    successLabel: "Sent",
    family: "rock",
    legacy: true,
  },
];

export const CLIMB_STYLE_FAMILIES: {
  id: ClimbStyleFamily;
  label: string;
}[] = [
  { id: "mountain", label: "Mountain" },
  { id: "rock", label: "Rock" },
  { id: "bouldering", label: "Bouldering" },
  { id: "ice", label: "Ice & mixed" },
  { id: "caving", label: "Caving" },
];

const STYLE_BY_ID = new Map(CLIMB_STYLES.map((style) => [style.id, style]));

export const DEFAULT_CLIMB_STYLE: ClimbStyle = "summit";

/** Old records predate the style field; they were summit trips. */
export function tripStyle(trip: { style?: ClimbStyle }): ClimbStyle {
  return trip.style ?? DEFAULT_CLIMB_STYLE;
}

export function climbStyleLabel(style: ClimbStyle): string {
  return STYLE_BY_ID.get(style)?.label ?? "Climb";
}

export function climbStyleSummary(style: ClimbStyle): string {
  return STYLE_BY_ID.get(style)?.summary ?? "";
}

export function climbSuccessLabel(style: ClimbStyle): string {
  return STYLE_BY_ID.get(style)?.successLabel ?? "Summited";
}

export function isClimbStyle(value: string): value is ClimbStyle {
  return STYLE_BY_ID.has(value as ClimbStyle);
}
