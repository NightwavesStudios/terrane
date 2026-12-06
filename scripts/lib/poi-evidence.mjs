/**
 * Shared evidence rules for the public POI catalogue.
 *
 * A record is publishable only when its name identifies a place, its location
 * is usable, and a source supports both the feature and the activity. The rules
 * are deliberately conservative: a mapped landform, a generic tag value or a
 * source that only says "campsite" is not evidence that people go there to do
 * the activity.
 *
 * The module is used by the activity bundle builder and the catalogue-wide
 * verification run. It does not fetch anything and does not replace the
 * per-source audits for climbing, caves or summits.
 */

import { facilityNameReason } from "./activity-name-rules.mjs";

export const POI_EVIDENCE_VERSION = 1;

/** OSM source identifiers that directly encode an activity, not a landform. */
export const OSM_ACTIVITY_SOURCES = {
  "mountain-biking": ["mountain-biking", "bikepacking"],
  /* The hiking source also supplies international trekking routes. */
  hiking: ["hiking", "trekking", "backpacking"],
  backpacking: "hiking",
  "horse-riding": "horse-riding",
  /* A signed cycle route is classified road or gravel when its surface is
     recorded, and keeps the legacy cycling id as a second membership. A route
     named as a bikepacking route is classified primarily as bikepacking. */
  cycling: ["cycling", "road-cycling", "gravel-cycling", "bikepacking"],
  "cycling-gravel": "gravel-cycling",
  "via-ferrata": "via-ferrata",
  surfing: "surfing",
  "scuba-diving": "scuba-diving",
  rapids: "whitewater",
  whitewater: "whitewater",
  canoe: "canoeing",
  kayaking: "kayaking",
  tubing: "tubing",
  rafting: "rafting",
  sup: "stand-up-paddleboarding",
  canyoning: "canyoning",
  freediving: "freediving",
  snorkeling: "snorkeling",
  "open-water-swimming": "open-water-swimming",
  "trail-running": "trail-running",
  scrambling: "scrambling",
  mountaineering: "mountaineering",
  paragliding: "paragliding",
  "free-flying-takeoff": "paragliding",
  "hang-gliding": "hang-gliding",
  "backcountry-skiing": "backcountry-skiing",
  snowshoeing: "snowshoeing",
  sledding: "sledding",
  "ski-downhill": "alpine-skiing",
  "ski-snow-park": "snowboarding",
  "ski-tour": "ski-touring",
  "ski-nordic": "cross-country-skiing",
};

export const ACTIVITY_IDS = new Set([
  ...Object.keys(OSM_ACTIVITY_SOURCES),
  ...Object.values(OSM_ACTIVITY_SOURCES).flat(),
]);

/** Activities for which a mapped OSM route or structure is itself evidence. */
const MAPPED_ROUTE_ACTIVITIES = new Set([
  "hiking",
  "backpacking",
  "snowshoeing",
  "sledding",
  "alpine-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "horse-riding",
  "mountain-biking",
  "cycling",
  "bikepacking",
  "via-ferrata",
  "kayaking",
  "whitewater",
  "tubing",
]);

/**
 * Names that describe a feature class or a tag value rather than a distinct
 * place. A name such as "Dive Site" or "Island" cannot be checked against a
 * real-world site, so it is quarantined even when the OSM element is real.
 */
const GENERIC_NAMES = new Set(
  [
    "dive site",
    "diving site",
    "diving zone",
    "dive spot",
    "surf spot",
    "surfing spot",
    "surfing site",
    "climbing area",
    "climbing site",
    "climbing spot",
    "hiking area",
    "hiking route",
    "hiking trail",
    "trail",
    "trailhead",
    "route",
    "path",
    "track",
    "mtb route",
    "mountain bike route",
    "kayak route",
    "paddle route",
    "ski run",
    "ski slope",
    "ski trail",
    "ski piste",
    "piste de ski",
    "ski de fond",
    "langlauf",
    "nordic trail",
    "nordic piste",
    "snow park",
    "snowpark",
    "terrain park",
    "fun park",
    "family park",
    "kids park",
    "half pipe",
    "halfpipe",
    "boarder cross",
    "boardercross",
    "downhill",
    "downhill run",
    "piste",
    "run",
    "connection",
    "sled run",
    "sledding run",
    "sled hill",
    "sledding hill",
    "sled area",
    "sledding area",
    "sledge area",
    "toboggan run",
    "toboggan hill",
    "canoe route",
    "via ferrata",
    "horse trail",
    "riding trail",
    "beach",
    "lake",
    "river",
    "pond",
    "reservoir",
    "creek",
    "stream",
    "bay",
    "ocean",
    "sea",
    "waterfall",
    "island",
    "rock",
    "cliff",
    "park",
    "mountain",
    "peak",
    "valley",
    "forest",
    "area",
    "spot",
    "site",
    "unnamed",
    "unknown",
    "campsite",
    "campground",
    "car park",
    "parking",
    "motor court",
    "trailhead parking",
  ].map((name) => name.normalize("NFKD").toLowerCase().replace(/\s+/g, " ").trim()),
);

const NUMBERED_GENERIC =
  /^(?:dive|diving|surf|surfing|climb|climbing|hike|hiking|mtb|mountain bike|kayak|paddle|canoe|horse|riding|via ferrata|ski|nordic|snowboard)\s+(?:site|spot|zone|area|route|trail|path|track|run|piste|slope|park)\s*(?:#|no|nr|number)?\s*\d*$/;

/** OSM contributors sometimes leave the activity key at the front of a name. */
export function cleanActivityName(name) {
  return String(name ?? "")
    .replace(
      /^(scuba_diving|mountain_biking|horse_riding|via_ferrata)\s+(?=[A-Za-z0-9])/i,
      "",
    )
    .replace(
      /^(?:ski\s?tour|skitour|ski de randonn[eé]e|esqu[ií] de monta[nñ]a|skialp|skibergsteigen|ski touring|backcountry ski)\s*[:\-–]\s*/i,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function normalizedName(name) {
  return cleanActivityName(name)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Why a name is not a distinct, checkable place, or null when it is usable.
 * This is intentionally about the name only; the source check follows.
 */
export function genericActivityNameReason(name) {
  const raw = String(name ?? "").trim();
  if (!raw) return "empty_name";
  const normalized = normalizedName(raw);
  if (!normalized) return "empty_name";
  if (GENERIC_NAMES.has(normalized)) return "generic_feature_name";
  if (NUMBERED_GENERIC.test(normalized)) return "generic_activity_name";
  if (/^\d+(?:[.,]\d+)?\s*(?:km|mi)\s+(?:loop|circuit|trail|route)$/i.test(normalized)) {
    return "generic_activity_name";
  }
  return null;
}

function validCoordinate(lat, lon) {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !(lat === 0 && lon === 0)
  );
}

function osmElementUrl(url) {
  return /^https?:\/\/www\.openstreetmap\.org\/(?:node|way|relation)\/\d+$/.test(
    String(url ?? ""),
  );
}

function referenceSource(sources) {
  return sources.find(
    (source) =>
      source &&
      typeof source.url === "string" &&
      /^https?:\/\//.test(source.url) &&
      source.kind !== "map" &&
      !/openstreetmap/i.test(source.label ?? "") &&
      !/openstreetmap\.org/i.test(source.url),
  );
}

/**
 * Evidence that this record is a place where the named activity happens.
 *
 * Accepted evidence:
 * - a generated OSM record whose source id directly encodes the activity;
 * - a curated record with a Wikipedia, official or specialist source;
 * - a curated via ferrata with a mapped OSM structure (the structure is the
 *   activity, not a generic landform).
 */
export function activityEvidence(place) {
  const activities = Array.isArray(place?.activities)
    ? place.activities
    : [];
  const primary = activities[0];
  if (!primary || !ACTIVITY_IDS.has(primary)) {
    return { method: null, reason: "missing_or_unsupported_activity" };
  }

  const sources = Array.isArray(place.sources) ? place.sources : [];
  const osm = place.osm;
  const sourceActivities = osm ? OSM_ACTIVITY_SOURCES[osm.sourceId] : undefined;
  const sourceSupportsActivity = Array.isArray(sourceActivities)
    ? sourceActivities.includes(primary)
    : sourceActivities === primary;
  if (osm && sourceSupportsActivity) {
    const mapSource = sources.find((source) => osmElementUrl(source?.url));
    if (!mapSource) {
      return { method: null, reason: "missing_osm_element" };
    }
    return {
      method: "osm_activity_tag",
      reason: "osm_tag_names_the_activity",
      sourceLabel: "OpenStreetMap activity tag (audit source)",
      sourceUrl: null,
    };
  }

  const reference = referenceSource(sources);
  if (reference) {
    return {
      method: reference.kind === "official" ? "official_source" : "reference_source",
      reason:
        reference.kind === "official"
          ? "official_source_describes_the_place"
          : "encyclopaedia_or_specialist_source_describes_the_place",
      sourceLabel: reference.label ?? "Named reference",
      sourceUrl: reference.url,
    };
  }

  const mappedSource = sources.find(
    (source) =>
      osmElementUrl(source?.url) &&
      (source.kind === "map" || /openstreetmap/i.test(source.label ?? "")),
  );
  if (mappedSource && MAPPED_ROUTE_ACTIVITIES.has(primary)) {
    return {
      method:
        primary === "via-ferrata"
          ? "osm_via_ferrata_structure"
          : "osm_mapped_route",
      reason:
        primary === "via-ferrata"
          ? "mapped_via_ferrata_structure"
          : "mapped_activity_route_or_structure",
      sourceLabel:
        primary === "via-ferrata"
          ? "OpenStreetMap via ferrata structure (audit source)"
          : "OpenStreetMap mapped activity route (audit source)",
      sourceUrl: null,
    };
  }

  return { method: null, reason: "no_activity_evidence" };
}

/**
 * A deterministic verdict for one activity place. Published means the record
 * satisfies the documented name, activity, location and source rules.
 */
export function activityVerdict(place) {
  const name = cleanActivityName(place?.name);
  const nameReason = genericActivityNameReason(name);
  if (nameReason) {
    return {
      status: "quarantined",
      reason: nameReason,
      evidence: null,
    };
  }
  if (facilityNameReason(name)) {
    return {
      status: "quarantined",
      reason: "facility_name",
      evidence: null,
    };
  }
  if (!Array.isArray(place?.activities) || place.activities.length === 0) {
    return {
      status: "quarantined",
      reason: "missing_activity",
      evidence: null,
    };
  }
  if (!validCoordinate(place?.lat, place?.lon)) {
    return {
      status: "quarantined",
      reason: "invalid_location",
      evidence: null,
    };
  }
  const evidence = activityEvidence(place);
  if (!evidence.method) {
    return {
      status: "quarantined",
      reason: evidence.reason,
      evidence: null,
    };
  }
  return {
    status: "published",
    reason: evidence.reason,
    evidence,
  };
}

export const ACTIVITY_EVIDENCE_RULE_TEXT =
  "A published activity place needs a specific place name (not a tag token or a generic feature class), at least one supported activity, a usable coordinate, and activity evidence: an OpenStreetMap tag that directly encodes the activity for generated records, a Wikipedia/official/specialist source for curated records, or a mapped via ferrata structure. Generic water bodies, settlements, unnamed features, facilities and bookings are quarantined, never published.";
