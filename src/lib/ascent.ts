import type { AscentStyle } from "../types/geography";

/**
 * The standard route's character, from a source statement rather than a
 * guess. Wikidata links most mountains to a Wikipedia article whose mountain
 * infobox records `easiest_route`; that text is the evidence, and the three
 * buckets below only make it filterable. A blank field stays unknown.
 *
 * These are not personal climb styles. The same summit can be a walk, a
 * scramble or a mountaineering day, and the source records what the climber did.
 */
export interface AscentClassification {
  style: AscentStyle;
  /** The source's own words, cleaned for display and capped in length. */
  label: string;
}

export const ASCENT_STYLES: {
  id: AscentStyle;
  label: string;
  summary: string;
}[] = [
  {
    id: "hike",
    label: "Hike",
    summary: "A walked route, track or trail to the summit.",
  },
  {
    id: "scramble",
    label: "Scramble",
    summary: "Hands-on ground, easy rock steps or a short rope.",
  },
  {
    id: "mountaineering",
    label: "Mountaineering",
    summary: "Snow, ice, glacier or technical alpine ground.",
  },
];

const ASCENT_LABEL = new Map(ASCENT_STYLES.map((style) => [style.id, style.label]));

export function ascentStyleLabel(style: AscentStyle | undefined): string {
  return style ? (ASCENT_LABEL.get(style) ?? "") : "";
}

/**
 * Strip the wiki markup that survives an infobox value and collapse it to one
 * readable line. This never adds facts; it only makes the source text legible
 * next to the source link.
 */
export function cleanRouteText(value: string): string {
  const cleaned = value
    .replace(/<ref[^>]*\/>/gi, " ")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, " ")
    .replace(/\{\{\s*yds\s*\|\s*([0-9][0-9.]*)\s*\}\}/gi, "YDS $1")
    .replace(/\{\{[^{}]*\}\}/g, " ")
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
    .replace(/\[\[([^\]]*)\]\]/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/'''?/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
    .trim();
  if (cleaned.length <= 140) return cleaned;
  const cut = cleaned.slice(0, 140);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 60 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

const MOUNTAINEERING =
  /glacier|glaciated|\bsnow\b|ice climb|icefall|alpine|mixed climb|mixed ground|crevasse|crampon|via ferrata|aid climb|rock climb|technical climb|\buiaa\b|mountaineer|\bexpedition\b|\byds\s*5\b|\bclass\s*5\b|\bgrade\s*(?:iii|iv|v|vi)\b/i;
const SCRAMBLE = /scrambl|\bclass\s*[34]\b|\byds\s*[34]\b|easy rock|rock step/i;
const HIKE =
  /hik(?:e|ing)|\bwalk(?:ed|ing)?\b|\btrack\b|\btrail\b|\bpath\b|footpath|\bclass\s*[12]\b|\byds\s*[12]\b|south slope|switchback|trekking|\btrek\b/i;

/**
 * Bucket a source route description. Mountaineering is tested first because
 * "snow hike" and "scree and snow climb" are alpine days, not walks; a plain
 * "scramble" stays a scramble. An unrecognised or blank description returns
 * null rather than a guess.
 */
export function classifyAscentRoute(value: string): AscentClassification | null {
  const label = cleanRouteText(value);
  if (!label) return null;
  if (MOUNTAINEERING.test(label)) return { style: "mountaineering", label };
  if (SCRAMBLE.test(label)) return { style: "scramble", label };
  if (HIKE.test(label)) return { style: "hike", label };
  // A bare "Climbing" or "climb" in an easiest-route field means technical
  // ground. It is checked last so "scramble, easy climb" stays a scramble.
  if (/\bclimb(?:ing)?\b/i.test(label)) {
    return { style: "mountaineering", label };
  }
  return null;
}
