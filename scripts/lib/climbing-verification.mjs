/**
 * Rules for deciding whether an OpenBeta climbing record has an independent
 * encyclopaedic identity.
 *
 * This is deliberately stricter than a name match. A climbing record is
 * verified only when all of these hold:
 *
 *   1. the record has a mapped coordinate (never a whole-degree default or 0,0);
 *   2. the cleaned record name is the exact English Wikipedia article title;
 *   3. the article's Wikidata item has a coordinate within 2 km of the record;
 *   4. the item is not a settlement or administrative area;
 *   5. the article is categorised as a climbing area or a climbable landform.
 *
 * A pass is identity evidence, not a field check, an access statement or a
 * claim that the climbing is currently open. Recorded-climb evidence is a
 * separate label on the catalogue row.
 */

/** Settlement and administrative items describe a town, not the crag beside it. */
export const SETTLEMENT_TYPES = new Set([
  "Q515", // city
  "Q3957", // town
  "Q532", // village
  "Q486972", // human settlement
  "Q15284", // municipality
  "Q56061", // administrative territorial entity
  "Q28575", // county
  "Q7275", // state
  "Q6256", // country
  "Q1549591", // big city
  "Q3266850", // municipality of Mexico
]);

/** A Wikipedia category that says the subject is a climbing place. */
export const CLIMBING_CATEGORY_RE =
  /\bclimbing\b|\bcrags?\b|\bbouldering\b|\bmountaineering\b/i;

/**
 * A landform that can hold a climb. Deliberately excludes roads, bridges,
 * buildings, lakes, rivers, waterfalls, parks, islands and neighbourhoods: a
 * same-named article about one of those is not evidence of a crag.
 */
export const LANDFORM_CATEGORY_RE =
  /\brock formations?\b|\bcliffs?\b|\bmountains?\b|\bmassifs?\b|\bsummits?\b|\bvalleys?\b|\bgorge?s?\b|\bcanyons?\b|\bpeaks?\b|\blandforms?\b|\bridges?\b|\bescarpments?\b|\bheadlands?\b|\bquarries\b|\bvolcanic plugs?\b|\bbuttes?\b|\bmesas?\b|\bspires?\b|\bdome[s]?\b|\btors?\b|\bboulders?\b|\bcrags?\b/i;

/**
 * The photo sync and this snapshot use the same display-name cleanup. Keep one
 * copy so a title cache built by the photo sync is usable here unchanged.
 */
export function cleanSpotName(value) {
  return (
    value
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[-–—•*]+\s*|\s*[-–—•*]+$/g, "")
      .replace(/^\d+\.\s+/, "")
      .trim()
  );
}

/**
 * A whole-degree point is a regional source default, and 0,0 is a missing
 * value. Neither is precise enough to confirm a named place within 2 km.
 */
export function isMappedCoordinate(lat, lon) {
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    (lat === 0 && lon === 0)
  ) {
    return false;
  }
  return !(Number.isInteger(lat) && Number.isInteger(lon));
}

/** Round the reported distance so the snapshot stays readable and stable. */
export function roundedDistanceKm(a, b) {
  const toRad = (value) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h));
  return Math.round(km * 1000) / 1000;
}

/**
 * Apply the identity rules to one candidate.
 */
export function verificationFor({ spot, hit, entity, categories }) {
  if (!spot || !hit?.qid || !entity) return null;
  if (!isMappedCoordinate(spot.lat, spot.lon)) return null;
  if (typeof entity.lat !== "number" || typeof entity.lon !== "number") {
    return null;
  }
  const distanceKm = roundedDistanceKm(spot, entity);
  if (distanceKm > 2) return null;
  if (entity.types.some((type) => SETTLEMENT_TYPES.has(type))) return null;

  const list = Array.isArray(categories) ? categories : [];
  const climbingCategory = list.find((category) =>
    CLIMBING_CATEGORY_RE.test(category),
  );
  if (climbingCategory) {
    return {
      ok: true,
      reason: "climbing_area_category",
      category: climbingCategory,
      distanceKm,
    };
  }

  const landformCategory = list.find((category) =>
    LANDFORM_CATEGORY_RE.test(category),
  );
  if (!landformCategory) return null;
  return {
    ok: true,
    reason: "landform_category",
    category: landformCategory,
    distanceKm,
  };
}

/** The display label the app uses for a verification reason code. */
export const VERIFICATION_REASON_LABELS = {
  climbing_area_category: "Wikipedia climbing-area category",
  landform_category: "Wikipedia landform category",
};
