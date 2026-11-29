/**
 * Discovery records sit beside the peak catalogue, not inside it.
 *
 * A discovery is a place worth going to that is not a summit: a hut, a
 * waterfall, a lake, a pass, a ravine, a scenic road or a historic site. It
 * carries its own source and editorial copy, so the peak catalogue's list
 * membership and record contract stay untouched.
 */
export type DiscoveryCategory =
  | "range"
  | "wilderness"
  | "park"
  | "notch"
  | "lake"
  | "waterfall"
  | "ravine"
  | "hut"
  | "drive"
  | "heritage";

/** A browse tab: a small group of related place types, derived from the data. */
export type DiscoveryFamilyId =
  | "stays"
  | "water"
  | "passes"
  | "drives"
  | "heritage"
  | "landscapes";

export interface DiscoveryFamily {
  id: DiscoveryFamilyId;
  label: string;
  summary: string;
  categories: DiscoveryCategory[];
}

/** The two map layers: area-scale landscapes and point-scale experiences. */
export type DiscoveryLayer = "landscape" | "experience";

/**
 * What a record is on the ground.
 *
 * A hut, a waterfall or a lake is a `poi`: one named feature at a point you can
 * walk up to. A scenic road or railway is a `route`: linear, with no single spot
 * to stand on. A range, wilderness, forest or state park is an `area`: a
 * landscape, not a pin. The kind follows the place type, so a tab can never mix
 * kinds and a range can never be counted as a point of interest.
 */
export type DiscoveryKind = "poi" | "route" | "area";

export interface DiscoveryPlace {
  slug: string;
  name: string;
  category: DiscoveryCategory;
  regionId: string;
  lat: number;
  lon: number;
  /** One line for cards and map previews. */
  summary: string;
  /** Two or three sentences for the place page. */
  detail: string;
  /** How to reach it, in one line. */
  access: string;
  elevationFt?: number;
  sourceUrl: string;
  sourceLabel: string;
}

export interface DiscoveryBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface DiscoveryRegion {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  summary: string;
  description: string;
  bounds: DiscoveryBounds;
  center: [number, number];
  sourceUrl: string;
  sourceLabel: string;
  checked: string;
}
