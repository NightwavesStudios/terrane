export type AscentStyle = "hike" | "scramble" | "mountaineering";

/**
 * The activity a published peak record stands for. A summit is a place, not an
 * activity: `peak-bagging` is the activity established by a publisher summit
 * roster, while the three ascent styles come from a source-stated route.
 */
export type PeakActivityId = AscentStyle | "peak-bagging";

export interface Peak {
  id?: string;
  slug: string;
  name: string;
  elevationM: number;
  elevationFt?: number;
  prominenceM?: number;
  prominenceFt?: number;
  location?: string;
  range?: string;
  description?: string;
  lat?: number;
  lon?: number;
  isHighpoint?: boolean;
  /** True when a publisher roster states this summit as an ascent objective. */
  rosterObjective?: true;
  sourceUrl?: string;
  elevationSourceUrl?: string;
  osmUrl?: string;
  /** The standard route's character, only where a source states it. */
  ascent?: AscentStyle;
  /** The source's own route description, cleaned for display. */
  ascentLabel?: string;
  ascentSourceUrl?: string;
}
