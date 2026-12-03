export type AscentStyle = "hike" | "scramble" | "mountaineering";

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
  rank?: number;
  listIds?: string[];
  /** Rank in each list this peak belongs to; ranks are list-specific. */
  listRanks?: Record<string, number>;
  sourceUrl?: string;
  elevationSourceUrl?: string;
  osmUrl?: string;
  /** The standard route's character, only where a source states it. */
  ascent?: AscentStyle;
  /** The source's own route description, cleaned for display. */
  ascentLabel?: string;
  ascentSourceUrl?: string;
}
