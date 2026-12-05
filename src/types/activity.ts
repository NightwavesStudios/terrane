/**
 * Curated outdoor activity places.
 *
 * These are places where an activity can be done, not route guides. A record
 * can belong to several activities (a long trail is hiking and backpacking; a
 * river can be a whitewater run and a kayaking destination) while remaining one
 * canonical place. No facility, rental desk, tour or lodging record belongs in
 * this layer.
 */
export const ACTIVITY_GROUPS = [
  "water",
  "trail",
  "snow",
  "wheels",
  "vertical",
] as const;

export type ActivityGroupId = (typeof ACTIVITY_GROUPS)[number];

export interface ActivityGroupDefinition {
  id: ActivityGroupId;
  label: string;
  summary: string;
}

export const ACTIVITY_GROUP_DEFINITIONS: readonly ActivityGroupDefinition[] = [
  {
    id: "water",
    label: "Water sports",
    summary: "Paddling, whitewater, tubing, surfing and dive destinations.",
  },
  {
    id: "trail",
    label: "Trails",
    summary: "Hiking, backpacking and horse-riding routes.",
  },
  {
    id: "snow",
    label: "Snow sports",
    summary: "Alpine and cross-country skiing, snowboarding, ski touring, snowshoeing and sledding.",
  },
  {
    id: "wheels",
    label: "Wheels",
    summary: "Mountain-bike trail systems and signed cycle routes.",
  },
  {
    id: "vertical",
    label: "Via ferrata",
    summary: "Protected climbing routes with fixed cables and ladders, kept separate from crags.",
  },
] as const;

export const ACTIVITY_DEFINITIONS = [
  {
    id: "kayaking",
    label: "Kayaking",
    group: "water",
    summary: "Sheltered water, coast and river paddling destinations.",
  },
  {
    id: "whitewater",
    label: "Whitewater",
    group: "water",
    summary: "Named river runs with moving or graded whitewater.",
  },
  {
    id: "tubing",
    label: "Tubing",
    group: "water",
    summary: "Seasonal river-tubing stretches managed for public use.",
  },
  {
    id: "surfing",
    label: "Surfing",
    group: "water",
    summary: "Named surf breaks and surf reserves.",
  },
  {
    id: "scuba-diving",
    label: "Scuba diving",
    group: "water",
    summary: "Named dive sites, wrecks and reefs with mapped entry or depth where the source records them.",
  },
  {
    id: "hiking",
    label: "Hiking",
    group: "trail",
    summary: "Day walks, summit trails and long-distance walking routes.",
  },
  {
    id: "backpacking",
    label: "Backpacking",
    group: "trail",
    summary: "Multi-day routes and wilderness areas for overnight travel.",
  },
  {
    id: "horse-riding",
    label: "Horse riding",
    group: "trail",
    summary: "Named bridleways and long-distance riding routes.",
  },
  {
    id: "alpine-skiing",
    label: "Alpine skiing",
    group: "snow",
    summary: "Named downhill pistes and ski runs in lift-served and backcountry areas.",
  },
  {
    id: "snowboarding",
    label: "Snowboarding",
    group: "snow",
    summary: "Named snow parks, terrain parks and boardercross features.",
  },
  {
    id: "ski-touring",
    label: "Ski touring",
    group: "snow",
    summary: "Named ski-touring routes and backcountry ski lines.",
  },
  {
    id: "cross-country-skiing",
    label: "Cross-country skiing",
    group: "snow",
    summary: "Named Nordic pistes and groomed cross-country trail systems.",
  },
  {
    id: "snowshoeing",
    label: "Snowshoeing",
    group: "snow",
    summary: "Winter walking routes and snow-covered trail destinations.",
  },
  {
    id: "sledding",
    label: "Sledding",
    group: "snow",
    summary: "Named sled and toboggan runs.",
  },
  {
    id: "mountain-biking",
    label: "Mountain biking",
    group: "wheels",
    summary: "Trail systems and backcountry rides for mountain bikes.",
  },
  {
    id: "cycling",
    label: "Cycling",
    group: "wheels",
    summary: "Signed rail trails and long-distance cycle routes.",
  },
  {
    id: "via-ferrata",
    label: "Via ferrata",
    group: "vertical",
    summary: "Protected climbing routes with fixed cables and ladders.",
  },
] as const satisfies readonly {
  id: string;
  label: string;
  group: ActivityGroupId;
  summary: string;
}[];

export type ActivityId = (typeof ACTIVITY_DEFINITIONS)[number]["id"];

export function activityGroupFor(activity: ActivityId): ActivityGroupId {
  return ACTIVITY_DEFINITIONS.find((definition) => definition.id === activity)?.group ?? "trail";
}

export type ActivitySourceKind = "official" | "reference" | "map";

export interface ActivitySource {
  label: string;
  url: string;
  license: string;
  kind: ActivitySourceKind;
}

export type ActivityLinkKind = "official" | "reference" | "guide";

/** A real destination for a reader: the source's own page, an encyclopaedia
 * entry, or the specialist guide for this activity. OpenStreetMap element
 * URLs are audit evidence and are never exposed through this shape. */
export interface ActivityLink {
  label: string;
  url: string;
  kind: ActivityLinkKind;
  note?: string;
}

export interface ActivityVerification {
  status: "verified";
  method: string;
  reason: string;
  source: string;
  sourceUrl: string | null;
  checkedAt: string;
}

export interface ActivityPlace {
  slug: string;
  name: string;
  /** The first activity is the primary one; the rest are also valid at this place. */
  activities: ActivityId[];
  country: string;
  region: string;
  lat: number;
  lon: number;
  summary: string;
  /** True when a person wrote the summary as an editorial place note. */
  editorial?: boolean;
  /** What to check before travelling; never a promise of access or conditions. */
  access: string;
  checkedAt: string;
  sources: ActivitySource[];
  /** Deterministic evidence verdict attached when the bundle is generated. */
  verification?: ActivityVerification;
  links?: ActivityLink[];
  /** Source tags retained from OpenStreetMap: website, Wikipedia, Wikidata, image. */
  external?: Record<string, string>;
}

/** One row of the cross-category Discover index. */
export interface ActivitySearchEntry {
  s: string;
  n: string;
  c: string;
  r: string;
  g: ActivityGroupId;
  a: ActivityId[];
  lat: number;
  lon: number;
  k: 0 | 1;
}

export interface ActivityPlaceCollection {
  version: number;
  checkedAt: string;
  places: ActivityPlace[];
}
