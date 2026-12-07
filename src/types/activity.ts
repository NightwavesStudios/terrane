/**
 * Curated outdoor activity places.
 *
 * These are places where an activity can be done, not route guides. A record
 * can belong to several activities (a long trail is hiking and backpacking; a
 * river can be a whitewater kayaking run and a tubing destination) while
 * remaining one canonical place. No facility, rental desk, tour or lodging
 * record belongs in this layer.
 *
 * The eight main categories are the map's colour and toggle units. Their
 * disciplines are the subclasses shown when a category is expanded. Several
 * disciplines have no verified places yet; they are part of the structure so a
 * future collection run can fill them without another taxonomy change.
 */
export const ACTIVITY_GROUPS = [
  "climbing",
  "mountains-trails",
  "caving",
  "paddling",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
] as const;

export type ActivityGroupId = (typeof ACTIVITY_GROUPS)[number];

export interface ActivityGroupDefinition {
  id: ActivityGroupId;
  label: string;
  summary: string;
  /** The main map colour and legend swatch for every discipline in the group. */
  color: string;
}

export const ACTIVITY_GROUP_DEFINITIONS: readonly ActivityGroupDefinition[] = [
  {
    id: "climbing",
    label: "Climbing",
    summary:
      "Rock, ice, alpine and protected climbing, from bouldering to via ferrata.",
    color: "#e39b73",
  },
  {
    id: "mountains-trails",
    label: "Mountains & Trails",
    summary:
      "Hiking, backpacking, trekking, peak bagging, scrambling and mountaineering.",
    color: "#8bc9a5",
  },
  {
    id: "caving",
    label: "Caving",
    summary:
      "Established show caves, public-access caves and guided caving. No sensitive wild cave locations or obscure entrances.",
    color: "#b9a7e6",
  },
  {
    id: "paddling",
    label: "Paddling",
    summary:
      "Kayaking, canoeing, rafting, tubing and stand-up paddleboarding. Whitewater and sea kayaking are kayaking subtypes.",
    color: "#5cb7d8",
  },
  {
    id: "water",
    label: "Water",
    summary:
      "Canyoning, surfing, scuba diving, freediving, snorkelling and open-water swimming.",
    color: "#5f8fce",
  },
  {
    id: "cycling-riding",
    label: "Cycling & Riding",
    summary:
      "Mountain biking, gravel and road cycling, bikepacking and horseback riding. Downhill and enduro are mountain-biking subtypes.",
    color: "#d8b567",
  },
  {
    id: "snow-ice",
    label: "Snow & Ice",
    summary:
      "Skiing, snowboarding, splitboarding, Nordic skiing, snowshoeing and winter mountaineering.",
    color: "#a9c7e6",
  },
  {
    id: "air",
    label: "Air",
    summary: "Paragliding and hang gliding launch sites.",
    color: "#e0a2c4",
  },
] as const;

export interface ActivityDefinition {
  id: string;
  label: string;
  group: ActivityGroupId;
  summary: string;
  /**
   * An aggregate that the existing source data already carries. It stays
   * visible so no verified place is dropped, but new collection should prefer
   * the modern discipline above it.
   */
  legacy?: boolean;
}

export const ACTIVITY_DEFINITIONS = [
  /* Climbing */
  {
    id: "sport-climbing",
    label: "Sport climbing",
    group: "climbing",
    summary: "Bolted single-pitch and multi-pitch sport routes.",
  },
  {
    id: "trad-climbing",
    label: "Trad climbing",
    group: "climbing",
    summary: "Traditional climbing where the leader places protection.",
  },
  {
    id: "bouldering",
    label: "Bouldering",
    group: "climbing",
    summary: "Short rock problems climbed without ropes.",
  },
  {
    id: "alpine-climbing",
    label: "Alpine climbing",
    group: "climbing",
    summary: "Mountain routes on rock, snow and ice.",
  },
  {
    id: "ice-climbing",
    label: "Ice climbing",
    group: "climbing",
    summary: "Waterfall ice and frozen seepage climbs.",
  },
  {
    id: "mixed-climbing",
    label: "Mixed climbing",
    group: "climbing",
    summary: "Routes that combine rock, ice and dry-tooling.",
  },
  {
    id: "big-wall-climbing",
    label: "Big wall climbing",
    group: "climbing",
    summary: "Long multi-day routes up large faces.",
  },
  {
    id: "via-ferrata",
    label: "Via ferrata",
    group: "climbing",
    summary: "Protected climbing routes with fixed cables and ladders.",
  },

  /* Mountains & Trails */
  {
    id: "hiking",
    label: "Hiking",
    group: "mountains-trails",
    summary: "Day walks, summit trails and long-distance walking routes.",
  },
  {
    id: "backpacking",
    label: "Backpacking",
    group: "mountains-trails",
    summary: "Multi-day routes and wilderness areas for overnight travel.",
  },
  {
    id: "trekking",
    label: "Trekking",
    group: "mountains-trails",
    summary: "Long, often supported walks through mountain country.",
  },
  {
    id: "peak-bagging",
    label: "Peak bagging",
    group: "mountains-trails",
    summary: "Named summits and list objectives climbed as a collection.",
  },
  {
    id: "scrambling",
    label: "Scrambling",
    group: "mountains-trails",
    summary: "Rocky ground that needs hands as well as feet.",
  },
  {
    id: "mountaineering",
    label: "Mountaineering",
    group: "mountains-trails",
    summary: "Ascents that combine walking, scrambling, snow and ice.",
  },
  {
    id: "trail-running",
    label: "Trail running",
    group: "mountains-trails",
    summary: "Off-road running routes and mountain trails.",
  },

  /* Caving */
  {
    id: "show-caves",
    label: "Established show caves",
    group: "caving",
    summary: "Caves open to visitors with an established visitor operation.",
  },
  {
    id: "public-access-caves",
    label: "Public-access caves",
    group: "caving",
    summary: "Cave systems with documented public access.",
  },
  {
    id: "guided-caving",
    label: "Established guided caving",
    group: "caving",
    summary: "Cave systems whose source text documents an established guided visit.",
  },

  /* Paddling */
  {
    id: "kayaking",
    label: "Kayaking",
    group: "paddling",
    summary:
      "Sheltered water, coast and river paddling destinations, including whitewater and sea kayaking.",
  },
  {
    id: "canoeing",
    label: "Canoeing",
    group: "paddling",
    summary: "Open-boat paddling on lakes, rivers and canals.",
  },
  {
    id: "rafting",
    label: "Rafting",
    group: "paddling",
    summary: "Named river runs used for guided or crewed rafts.",
  },
  {
    id: "tubing",
    label: "Tubing",
    group: "paddling",
    summary: "Seasonal river-tubing stretches managed for public use.",
  },
  {
    id: "stand-up-paddleboarding",
    label: "Stand-up paddleboarding",
    group: "paddling",
    summary: "Sheltered water and coastal routes for stand-up paddleboards.",
  },

  /* Water */
  {
    id: "canyoning",
    label: "Canyoning",
    group: "water",
    summary: "Canyons travelled by swimming, jumping, sliding and ropework.",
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
    summary:
      "Named dive sites, wrecks and reefs with mapped entry or depth where the source records them.",
  },
  {
    id: "freediving",
    label: "Freediving",
    group: "water",
    summary: "Named sites used for breath-hold diving.",
  },
  {
    id: "snorkeling",
    label: "Snorkeling",
    group: "water",
    summary: "Shallow reefs, bays and clear-water sites for snorkellers.",
  },
  {
    id: "open-water-swimming",
    label: "Open-water swimming",
    group: "water",
    summary: "Lakes, rivers and coastal water used for open-water swimming.",
  },

  /* Cycling & Riding */
  {
    id: "mountain-biking",
    label: "Mountain biking",
    group: "cycling-riding",
    summary:
      "Trail systems and backcountry rides for mountain bikes, including downhill and enduro.",
  },
  {
    id: "gravel-cycling",
    label: "Gravel cycling",
    group: "cycling-riding",
    summary: "Unpaved roads, rail trails and mixed-surface routes.",
  },
  {
    id: "road-cycling",
    label: "Road cycling",
    group: "cycling-riding",
    summary: "Signed paved routes and long-distance road rides.",
  },
  {
    id: "bikepacking",
    label: "Bikepacking",
    group: "cycling-riding",
    summary: "Multi-day off-road and mixed-surface rides with overnight gear.",
  },
  {
    id: "horseback-riding",
    label: "Horseback riding",
    group: "cycling-riding",
    summary: "Named bridleways and long-distance riding routes.",
  },
  {
    id: "cycling-routes",
    label: "Cycling routes",
    group: "cycling-riding",
    summary:
      "Existing sourced rail trails and long-distance cycle routes before surface and discipline were recorded.",
    legacy: true,
  },

  /* Snow & Ice */
  {
    id: "skiing",
    label: "Skiing",
    group: "snow-ice",
    summary: "Named downhill pistes and ski runs, in lift-served and backcountry areas.",
  },
  {
    id: "backcountry-skiing",
    label: "Backcountry skiing",
    group: "snow-ice",
    summary: "Ungroomed ski terrain away from lift service.",
  },
  {
    id: "ski-touring",
    label: "Ski touring",
    group: "snow-ice",
    summary: "Named ski-touring routes and backcountry ski lines.",
  },
  {
    id: "snowboarding",
    label: "Snowboarding",
    group: "snow-ice",
    summary: "Named snow parks, terrain parks and boardercross features.",
  },
  {
    id: "splitboarding",
    label: "Splitboarding",
    group: "snow-ice",
    summary: "Backcountry snowboard tours using splitboards.",
  },
  {
    id: "cross-country-skiing",
    label: "Cross-country skiing",
    group: "snow-ice",
    summary: "Named Nordic pistes and groomed cross-country trail systems.",
  },
  {
    id: "snowshoeing",
    label: "Snowshoeing",
    group: "snow-ice",
    summary: "Winter walking routes and snow-covered trail destinations.",
  },
  {
    id: "winter-mountaineering",
    label: "Winter mountaineering",
    group: "snow-ice",
    summary: "Mountain routes climbed in winter conditions.",
  },
  {
    id: "sledding",
    label: "Sledding",
    group: "snow-ice",
    summary: "Named sled and toboggan runs already in the verified catalogue.",
    legacy: true,
  },

  /* Air */
  {
    id: "paragliding",
    label: "Paragliding",
    group: "air",
    summary: "Named paragliding launch sites.",
  },
  {
    id: "hang-gliding",
    label: "Hang gliding",
    group: "air",
    summary: "Named hang-gliding launch sites.",
  },
] as const satisfies readonly ActivityDefinition[];

export type ActivityId = (typeof ACTIVITY_DEFINITIONS)[number]["id"];

/**
 * Existing bundles predate the discipline split. These aliases are read-only
 * migration shims: a record keeps its old activity id, while the UI and map
 * present the modern discipline. `whitewater` is intentionally a kayaking
 * subtype, and `alpine-skiing` and `horse-riding` are renamed disciplines.
 */
export const LEGACY_ACTIVITY_ALIASES = {
  whitewater: {
    label: "Whitewater kayaking",
    group: "paddling",
    discipline: "kayaking",
  },
  "alpine-skiing": {
    label: "Skiing",
    group: "snow-ice",
    discipline: "skiing",
  },
  "horse-riding": {
    label: "Horseback riding",
    group: "cycling-riding",
    discipline: "horseback-riding",
  },
  cycling: {
    label: "Cycling routes",
    group: "cycling-riding",
    discipline: "cycling-routes",
  },
} as const satisfies Record<
  string,
  { label: string; group: ActivityGroupId; discipline: ActivityId }
>;

export type LegacyActivityId = keyof typeof LEGACY_ACTIVITY_ALIASES;

/** An activity id as it appears in an existing place record. */
export type RecordedActivityId = ActivityId | LegacyActivityId;

export function activityDefinitionFor(
  activity: RecordedActivityId,
): ActivityDefinition | undefined {
  return ACTIVITY_DEFINITIONS.find((definition) => definition.id === activity);
}

export function activityGroupFor(
  activity: RecordedActivityId,
): ActivityGroupId {
  const alias = LEGACY_ACTIVITY_ALIASES[activity as LegacyActivityId];
  if (alias) return alias.group;
  return activityDefinitionFor(activity)?.group ?? "mountains-trails";
}

/** The modern discipline an existing record's activity id belongs to. */
export function activityDisciplineFor(
  activity: RecordedActivityId,
): ActivityId {
  const alias = LEGACY_ACTIVITY_ALIASES[activity as LegacyActivityId];
  if (alias) return alias.discipline;
  return activity as ActivityId;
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

/**
 * "independent" means a named reference, encyclopaedia, specialist or official
 * source describes the place. "source-tagged" means OpenStreetMap maps the
 * activity there; that is evidence, not independent verification.
 */
export type ActivityVerificationStatus = "independent" | "source-tagged";

export const ACTIVITY_VERIFICATION_LABELS: Record<
  ActivityVerificationStatus,
  string
> = {
  independent: "independent source",
  "source-tagged": "source-tagged (OpenStreetMap)",
};

export interface ActivityVerification {
  status: ActivityVerificationStatus;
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
  activities: RecordedActivityId[];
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
  /** Provenance for a record returned by an Adventure Projects Data API. */
  adventureProjects?: {
    source: string;
    sourceId: string;
    apiUrl: string;
    fetchedAt: string;
    rawType: string | null;
    difficulty: string | null;
    length: number | null;
    ascent: number | null;
    descent: number | null;
    high: number | null;
    low: number | null;
  };
}

/** One row of the cross-category Discover index. */
export interface ActivitySearchEntry {
  s: string;
  n: string;
  c: string;
  r: string;
  g: ActivityGroupId;
  a: RecordedActivityId[];
  lat: number;
  lon: number;
  k: 0 | 1;
}

export interface ActivityPlaceCollection {
  version: number;
  checkedAt: string;
  places: ActivityPlace[];
}

/** The compact record the globe needs; full detail fields stay in L2 chunks. */
export interface ActivityMapPlace {
  slug: string;
  name: string;
  country: string;
  region: string;
  activities: RecordedActivityId[];
  lat: number;
  lon: number;
}

/** On-disk compact L2 record, keyed short to keep the map payload small. */
export interface ActivityMapRecord {
  s: string;
  n: string;
  c: string;
  r: string;
  a: RecordedActivityId[];
  lat: number;
  lon: number;
}

export interface ActivityMapCollection {
  version: number;
  checkedAt: string;
  places: ActivityMapRecord[];
}
