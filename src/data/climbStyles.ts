import type { ClimbStyle } from "../types/record";

export interface ClimbStyleMeta {
  id: ClimbStyle;
  label: string;
  summary: string;
  /** The success label for this style: Summited, Sent or Through. */
  successLabel: string;
}

/**
 * The styles a climb can take. This is a record of what the climber did, not a
 * sourced claim about a mountain: the same summit can be a walk, a scramble or
 * a mountaineering day. The sourced catalogue is summit objectives plus one
 * editorial route list; trip style remains personal record data.
 */
export const CLIMB_STYLES: ClimbStyleMeta[] = [
  {
    id: "summit",
    label: "Summit",
    summary: "A walk-up or non-technical ascent to a summit.",
    successLabel: "Summited",
  },
  {
    id: "scramble",
    label: "Scramble",
    summary: "Hands-on ground, easy rock steps or a short rope.",
    successLabel: "Summited",
  },
  {
    id: "mountaineering",
    label: "Mountaineering",
    summary: "Snow, ice, glacier or alpine ground.",
    successLabel: "Summited",
  },
  {
    id: "rock",
    label: "Rock",
    summary: "A rock route, crag day or top-rope session.",
    successLabel: "Sent",
  },
  {
    id: "ice",
    label: "Ice",
    summary: "Ice routes and frozen ground.",
    successLabel: "Sent",
  },
  {
    id: "mixed",
    label: "Mixed",
    summary: "Rock and ice in one line.",
    successLabel: "Sent",
  },
  {
    id: "boulder",
    label: "Boulder",
    summary: "Boulder problems, pads and short efforts.",
    successLabel: "Sent",
  },
  {
    id: "cave",
    label: "Cave",
    summary: "Cave trips and underground routes.",
    successLabel: "Through",
  },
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
