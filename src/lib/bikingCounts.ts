import meta from "../../data/biking/meta.json";

/**
 * The mountain-biking counts, from the generated catalogue meta.
 *
 * The trail records are hundreds of megabytes of JSON, so the map and the
 * group switch read only this small file. The biking gate keeps these figures
 * equal to the published trail records.
 */
export const TRAIL_COUNT: number = meta.published;
export const OFFICIAL_TRAIL_COUNT: number = meta.access.official;
export const MAP_ONLY_TRAIL_COUNT: number = meta.access["map-only"];
