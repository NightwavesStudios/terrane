import {
  EXPERIENCE_ACTIVITY_LABELS,
  EXPERIENCE_TYPE_BY_ID,
} from "../data/experienceTypes";
import type {
  Experience,
  ExperienceActivity,
  ExperienceIndexEntry,
  ExperienceTypeId,
} from "../types/experience";
import type { PlaceSource } from "../types/place";

export type PromotionRole = "experience" | "supporting" | "unqualified";

export interface PromotionResult {
  entry: ExperienceIndexEntry | null;
  /** The full record used by the build-time publication gate. */
  record?: Experience | null;
  role: PromotionRole;
  reason: string;
  source: "climbing" | "peak" | "cave" | "route";
}

export interface PromotionSpot {
  key: string;
  slug: string;
  name: string;
  country: string;
  region: string;
  lat: number | null;
  lon: number | null;
  kind: "area" | "crag" | "boulder_area";
  parentKey: string | null;
  childBuckets: number[];
  disciplines: readonly { id: string; count: number }[];
  mountainProjectId: string | null;
}

export interface PromotionPeak {
  slug: string;
  name: string;
  elevationM: number;
  lat?: number | null;
  lon?: number | null;
  range?: string;
  listIds?: string[];
  sourceUrl?: string;
}

export interface PromotionCave {
  systemKey: string;
  systemName: string;
  slug: string;
  country: string;
  lat: number;
  lon: number;
  auditCode: number;
  visitorSignals: readonly string[];
  entranceNames: readonly string[];
}

export interface PromotionRoute {
  slug: string;
  name: string;
  grade?: string;
  wall?: string;
  area?: string;
  activity: ExperienceActivity;
  lat: number;
  lon: number;
  region: string;
  canonicalUrl: string;
  placeId: string;
  sourceUrl?: string;
  sourceLabel?: string;
  sourceLicense?: string;
}

const SPOT_KIND_LABEL = {
  area: "Climbing area",
  crag: "Crag",
  boulder_area: "Bouldering area",
} as const;

const STYLE_ACTIVITY: Record<string, ExperienceActivity> = {
  trad: "rock_climbing",
  sport: "rock_climbing",
  multipitch: "rock_climbing",
  bigwall: "rock_climbing",
  aid: "rock_climbing",
  tr: "rock_climbing",
  deepwatersolo: "rock_climbing",
  bouldering: "bouldering",
  ice: "ice_climbing",
  mixed: "ice_climbing",
  alpine: "mountaineering",
  snow: "mountaineering",
};

const STYLE_LABEL: Record<string, string> = {
  trad: "Trad",
  sport: "Sport",
  multipitch: "Multipitch",
  bigwall: "Big wall",
  aid: "Aid",
  tr: "Top rope",
  deepwatersolo: "Deep water solo",
  bouldering: "Boulder",
  ice: "Ice",
  mixed: "Mixed",
  alpine: "Alpine",
  snow: "Snow",
};

function uniqueActivities(
  values: readonly ExperienceActivity[],
): ExperienceActivity[] {
  return [...new Set(values)];
}

/** Some OpenBeta roots carry a leading separator; it is not part of the name. */
function cleanSpotName(value: string): string {
  return value.replace(/^[\s\-–—.,*]+/, "").trim();
}

function isTestRecord(name: string, region: string): boolean {
  return (
    /^(test|empty|dummy|sample|placeholder)\b/i.test(name) ||
    /^test\b/i.test(region.trim())
  );
}

function clampQuality(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function searchText(
  name: string,
  region: string,
  country: string,
  type: ExperienceTypeId,
  activities: readonly ExperienceActivity[],
): string {
  const typeLabel = EXPERIENCE_TYPE_BY_ID.get(type)?.label ?? type;
  const activityLabels = activities
    .map((activity) => EXPERIENCE_ACTIVITY_LABELS[activity])
    .join(" ");
  return `${name} ${region} ${country} ${typeLabel} ${activityLabels}`.toLowerCase();
}

function entry(input: {
  id: string;
  name: string;
  type: ExperienceTypeId;
  activities: ExperienceActivity[];
  lat: number;
  lon: number;
  country: string;
  region: string;
  placeKind: ExperienceIndexEntry["placeKind"];
  placeId: string;
  canonicalUrl: string;
  summary: string;
  quality: number;
}): ExperienceIndexEntry {
  return {
    id: input.id,
    name: input.name.trim(),
    kind: "destination",
    type: input.type,
    activities: input.activities,
    lat: input.lat,
    lon: input.lon,
    country: input.country.trim(),
    region: input.region.trim(),
    placeKind: input.placeKind,
    placeId: input.placeId,
    canonicalUrl: input.canonicalUrl,
    summary: input.summary,
    quality: clampQuality(input.quality),
    sourceCount: 1,
    verificationLevel: "source_supported",
    reviewMode: "source_audit",
    searchText: searchText(
      input.name,
      input.region,
      input.country,
      input.type,
      input.activities,
    ),
  };
}

function recordSource(input: {
  id: string;
  publisher: string;
  url: string;
  license: string;
  independenceKey: string;
}): PlaceSource {
  return {
    id: input.id,
    publisher: input.publisher,
    url: input.url,
    license: input.license,
    recordId: input.independenceKey,
    retrievedAt: "2026-11-30",
    checkedAt: "2026-11-30",
    independenceKey: input.independenceKey,
  };
}

/**
 * The full record is never persisted by the index generator, but building it
 * means every published card passed the same source-audit publication gate as
 * any future hand-reviewed experience.
 */
function experienceRecord(
  promoted: ExperienceIndexEntry,
  source: PlaceSource,
  destinationRelevance: "high" | "medium" = "high",
): Experience {
  return {
    id: promoted.id,
    name: promoted.name,
    kind: "destination",
    type: promoted.type,
    activities: promoted.activities,
    summary: promoted.summary,
    primaryPlace: {
      kind: promoted.placeKind,
      id: promoted.placeId,
      name: promoted.name,
    },
    associatedPlaces: [],
    routes: [],
    accessPoints: [],
    location: { lat: promoted.lat, lon: promoted.lon },
    country: promoted.country,
    regionPath: promoted.region ? [promoted.region] : [],
    sources: [source],
    verification: {
      level: "source_supported",
      evidenceSourceIds: [source.id],
      reviewMode: "source_audit",
      humanReviewed: false,
      reviewer: "Terrane source audit",
      reviewedAt: "2026-11-30",
      sampleSize: 25,
      auditReportId: "experience-audit:2026-11-30",
      automatedChecks: [
        "promotion_rule",
        "coordinate_bounds",
        "source_present",
      ],
    },
    publication: {
      status: "published",
      approvedBy: "Terrane catalogue",
      approvedAt: "2026-11-30",
    },
    freshness: { checkedAt: "2026-11-30" },
    quality: {
      destinationRelevance,
      sourceCount: 1,
      hasGeometry: false,
      accessEvidence: false,
      score: promoted.quality,
    },
    canonicalUrl: promoted.canonicalUrl,
    unknownFields: [],
  };
}

function stylesForSpot(spot: PromotionSpot): string[] {
  return spot.disciplines
    .slice()
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .map((discipline) => STYLE_LABEL[discipline.id] ?? discipline.id);
}

function climbingActivities(spot: PromotionSpot): ExperienceActivity[] {
  if (spot.kind === "boulder_area") return ["bouldering"];
  const mapped = spot.disciplines
    .map((discipline) => STYLE_ACTIVITY[discipline.id])
    .filter((activity): activity is ExperienceActivity => Boolean(activity));
  return uniqueActivities(mapped.length ? mapped : ["rock_climbing"]);
}

/**
 * A crag is a destination. A named area is a destination when it has direct
 * style evidence or published children. A hierarchy-only root with neither is
 * supporting geography, not a discovery card.
 */
export function promoteClimbingSpot(spot: PromotionSpot): PromotionResult {
  const displayName = cleanSpotName(spot.name);
  if (!displayName) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing name",
      source: "climbing",
    };
  }
  if (isTestRecord(displayName, spot.region)) {
    return {
      entry: null,
      role: "unqualified",
      reason: "test or placeholder record, not a destination",
      source: "climbing",
    };
  }
  if (
    spot.lat === null ||
    spot.lon === null ||
    !Number.isFinite(spot.lat) ||
    !Number.isFinite(spot.lon)
  ) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing coordinates",
      source: "climbing",
    };
  }
  if (!spot.country.trim()) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing country",
      source: "climbing",
    };
  }
  /* A nested area or crag is a component of its parent, like a trail section:
     it belongs on the parent page, not as a competing discovery card. A root
     area is a destination only when it has style or child evidence. */
  if (spot.parentKey !== null) {
    return {
      entry: null,
      role: "supporting",
      reason:
        spot.kind === "area"
          ? "nested area; supporting component of its parent"
          : "nested crag; supporting component of its parent area",
      source: "climbing",
    };
  }
  if (
    spot.kind === "area" &&
    spot.disciplines.length === 0 &&
    spot.childBuckets.length === 0
  ) {
    return {
      entry: null,
      role: "supporting",
      reason: "hierarchy-only area with no styles or children",
      source: "climbing",
    };
  }

  const type: ExperienceTypeId =
    spot.kind === "boulder_area"
      ? "bouldering_area"
      : spot.kind === "crag"
        ? "crag"
        : "climbing_area";
  const activities = climbingActivities(spot);
  const styles = stylesForSpot(spot);
  const styleSummary = styles.length
    ? styles.slice(0, 3).join(" · ")
    : "Style not recorded";
  const summary = `${SPOT_KIND_LABEL[spot.kind]} · ${styleSummary} · ${spot.country}`;
  const quality =
    50 +
    (spot.disciplines.length ? 15 : 0) +
    (spot.mountainProjectId ? 10 : 0) +
    (spot.childBuckets.length ? 5 : 0) +
    5;

  const promoted = entry({
    id: `spot:${spot.key}`,
    name: displayName,
    type,
    activities,
    lat: spot.lat,
    lon: spot.lon,
    country: spot.country,
    region: spot.region,
    placeKind: "spot",
    placeId: spot.key,
    canonicalUrl: `/places/${spot.slug}`,
    summary,
    quality,
  });

  return {
    entry: promoted,
    record: experienceRecord(
      promoted,
      recordSource({
        id: `openbeta:${spot.key}`,
        publisher: "OpenBeta",
        url: "https://openbeta.io/",
        license: "CC0-1.0",
        independenceKey: `openbeta:${spot.key}`,
      }),
    ),
    role: "experience",
    reason:
      spot.kind === "area"
        ? "named area with style or child evidence"
        : "named crag or boulder area",
    source: "climbing",
  };
}

/**
 * A curated list peak is a recognized summit objective. It is not automatically
 * a hike: the approach stays unknown until a route or trail source documents it.
 */
export function promotePeak(peak: PromotionPeak): PromotionResult {
  if (!peak.name.trim()) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing name",
      source: "peak",
    };
  }
  if (
    typeof peak.lat !== "number" ||
    typeof peak.lon !== "number" ||
    !Number.isFinite(peak.lat) ||
    !Number.isFinite(peak.lon)
  ) {
    return {
      entry: null,
      role: "supporting",
      reason: "no summit coordinate; remains mountain geography",
      source: "peak",
    };
  }

  const parts: string[] = [];
  if (Number.isFinite(peak.elevationM)) {
    parts.push(`${peak.elevationM.toLocaleString("en-US")} m`);
  }
  if (peak.range?.trim()) parts.push(peak.range.trim());
  parts.push("recognized summit objective; approach not sourced");
  const quality =
    55 +
    (Number.isFinite(peak.elevationM) ? 10 : 0) +
    (peak.range?.trim() ? 5 : 0) +
    (peak.sourceUrl ? 5 : 0) +
    ((peak.listIds?.length ?? 0) > 1 ? 10 : 0);

  const promoted = entry({
    id: `peak:${peak.slug}`,
    name: peak.name,
    type: "summit_objective",
    activities: ["hiking", "mountaineering"],
    lat: peak.lat,
    lon: peak.lon,
    country: "Unknown",
    region: peak.range ?? "",
    placeKind: "peak",
    placeId: peak.slug,
    canonicalUrl: `/peaks/${peak.slug}`,
    summary: parts.join(" · "),
    quality,
  });

  return {
    entry: promoted,
    record: experienceRecord(
      promoted,
      recordSource({
        id: `peak:${peak.slug}`,
        publisher: peak.sourceUrl ? "Curated peak list" : "Wikidata",
        url: peak.sourceUrl ?? "https://www.wikidata.org/",
        license: peak.sourceUrl ? "Publisher terms" : "CC0-1.0",
        independenceKey: `peak:${peak.slug}`,
      }),
    ),
    role: "experience",
    reason: "curated summit objective",
    source: "peak",
  };
}

/**
 * Destination evidence gets a cave into the candidate pool, but a visitor-facing
 * signal (operator, website, opening hours, capacity, access tag) is required
 * before it becomes a cave visit. An entrance alone is never a trip.
 */
export function promoteCave(cave: PromotionCave): PromotionResult {
  if (!cave.systemName.trim()) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing cave name",
      source: "cave",
    };
  }
  if (!Number.isFinite(cave.lat) || !Number.isFinite(cave.lon)) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing coordinates",
      source: "cave",
    };
  }
  if (!cave.country.trim()) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing country",
      source: "cave",
    };
  }
  if (cave.auditCode !== 0) {
    return {
      entry: null,
      role: "supporting",
      reason:
        cave.auditCode === 1
          ? "credible cave identity without destination evidence"
          : "not a published cave record",
      source: "cave",
    };
  }
  if (!cave.visitorSignals.length) {
    return {
      entry: null,
      role: "supporting",
      reason: "destination evidence but no visitor-facing signal",
      source: "cave",
    };
  }

  const signalLabel = cave.visitorSignals.slice(0, 3).join(" · ");
  const promoted = entry({
    id: `cave:${cave.systemKey}`,
    name: cave.systemName,
    type: "cave_trip",
    activities: ["caving", "sightseeing"],
    lat: cave.lat,
    lon: cave.lon,
    country: cave.country,
    region: cave.country,
    placeKind: "cave",
    placeId: cave.systemKey,
    canonicalUrl: `/caves/${cave.slug}`,
    summary: `Cave visit · ${signalLabel} · ${cave.country}`,
    quality: 60 + Math.min(20, cave.visitorSignals.length * 4) + 5,
  });

  return {
    entry: promoted,
    record: experienceRecord(
      promoted,
      recordSource({
        id: `osm:${cave.systemKey}`,
        publisher: "OpenStreetMap",
        url: "https://www.openstreetmap.org/",
        license: "ODbL-1.0",
        independenceKey: `osm:${cave.systemKey}`,
      }),
    ),
    role: "experience",
    reason: "destination evidence with visitor-facing information",
    source: "cave",
  };
}

/**
 * A named route with a grade at a sourced wall is an objective. The point is
 * the wall, not an invented route line.
 */
export function promoteRoute(route: PromotionRoute): PromotionResult {
  if (!route.name.trim()) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing route name",
      source: "route",
    };
  }
  if (!Number.isFinite(route.lat) || !Number.isFinite(route.lon)) {
    return {
      entry: null,
      role: "unqualified",
      reason: "missing wall location",
      source: "route",
    };
  }

  const promoted = entry({
    id: `route:${route.slug}`,
    name: route.name,
    type: "route_objective",
    activities: [route.activity],
    lat: route.lat,
    lon: route.lon,
    country: "United States",
    region: route.region,
    placeKind: "place",
    placeId: route.placeId,
          canonicalUrl: `/discover/route/${route.slug}`,
    summary: `${route.grade ?? "Grade not recorded"} · ${
      route.wall ?? "Wall not recorded"
    } · route objective; line not mapped`,
    quality: 72,
  });

  return {
    entry: promoted,
    record: experienceRecord(
      promoted,
      recordSource({
        id: `usfs:${route.slug}`,
        publisher: route.sourceLabel ?? "USFS Bighorn climbing inventory",
        url: route.sourceUrl ?? "https://www.fs.usda.gov/",
        license: route.sourceLicense ?? "U.S. federal government data",
        independenceKey: `usfs:${route.slug}`,
      }),
      "medium",
    ),
    role: "experience",
    reason: "sourced route objective at a published wall",
    source: "route",
  };
}
