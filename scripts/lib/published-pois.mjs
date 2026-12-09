/**
 * Rules for the POI payloads the app actually ships.
 *
 * The source audits answer "was this record admitted from a published source?".
 * This module answers the separate question the app depends on: "is every
 * record in the client payload a real, placeable activity with a citation the
 * reader can follow?"
 *
 * It reads the same files the browser reads — the activity bundles, the
 * climbing and cave shards, and the compiled peak catalogue — and returns every
 * rule failure instead of dropping a record silently. A hierarchy container is
 * allowed to lack a coordinate because it is a browse node, not a destination;
 * it is reported separately so the count is never hidden.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { importBundledModule } from "./script-utils.mjs";

/** The 34 activity ids the catalogue may name. */
const VERIFICATION_FILE = path.join("public", "data", "verification.json");

/**
 * The doability manifest is the visibility gate. When it exists, the validator
 * checks only records the app can ship; a missing manifest keeps the older
 * source-audit behaviour for fixture directories.
 */
function verifiedSets(root) {
  const file = path.join(root, VERIFICATION_FILE);
  if (!existsSync(file)) return null;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  return {
    climbing: new Set(manifest.verified?.climbing ?? []),
    cave: new Set(manifest.verified?.cave ?? []),
  };
}

export const ACTIVITY_IDS = new Set([
  "kayaking",
  "canoeing",
  "whitewater",
  "rafting",
  "stand-up-paddleboarding",
  "tubing",
  "surfing",
  "scuba-diving",
  "canyoning",
  "freediving",
  "snorkeling",
  "open-water-swimming",
  "hiking",
  "trekking",
  "backpacking",
  "scrambling",
  "mountaineering",
  "trail-running",
  "alpine-skiing",
  "backcountry-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "snowshoeing",
  "sledding",
  "horse-riding",
  "mountain-biking",
  "bikepacking",
  "cycling",
  "road-cycling",
  "gravel-cycling",
  "via-ferrata",
  "paragliding",
  "hang-gliding",
]);

/** The seven category bundles the map and catalogue load. */
export const ACTIVITY_GROUPS = [
  "climbing",
  "mountains-trails",
  "caving",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
];

/** Four stable slug-hash chunks per activity category. */
export const ACTIVITY_CHUNK_COUNT = 4;

const CLIMBING_KINDS = new Set(["a", "c", "b"]);
const CLIMBING_DISCIPLINES = new Set([
  "trad",
  "sport",
  "bouldering",
  "multipitch",
  "ice",
  "mixed",
  "alpine",
  "aid",
  "tr",
  "snow",
  "deepwatersolo",
]);
const CLIMBING_KEY = /^(?:\d+|ob[0-9a-f]{12})$/;
const CAVE_KEY = /^(?:[nwr]\d+|h[0-9a-f]{12})$/;
const CAVE_AUDIT_PUBLISHED = new Set([0, 1, 6]);
const CAVE_ACCESS_OPEN = 0;

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Lower-case identity used only to catch a record shipped twice. */
export function normalizeIdentity(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A coordinate that can be placed and measured from. */
export function coordinatesValid(lat, lon) {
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

/** An outbound URL a reader can open, never a bare search string. */
export function citationUrlIsResolvable(url) {
  return typeof url === "string" && /^https?:\/\/[^\s]+$/i.test(url);
}

/**
 * The exact page a climbing row cites. A numeric key is the Mountain Project
 * area id; a verified row carries its exact English Wikipedia article. An
 * unverified OpenBeta UUID has only a dataset id, which is not a source page.
 */
export function climbingCitationUrl(row) {
  const key = String(row?.[1] ?? "");
  const article = typeof row?.[11] === "string" ? row[11].trim() : "";
  if (article) {
    return `https://en.wikipedia.org/wiki/${encodeURIComponent(
      article.replace(/ /g, "_"),
    )}`;
  }
  if (/^\d+$/.test(key)) {
    return `https://www.mountainproject.com/area/${key}`;
  }
  const openBeta = typeof row?.[13] === "string" ? row[13].trim() : "";
  if (/^https:\/\/openbeta\.io\/area\/[0-9a-f-]{36}$/i.test(openBeta)) {
    return openBeta;
  }
  return null;
}

/** A verification block that names its method and source, with a check date. */
export function activityVerificationValid(verification) {
  if (!verification || typeof verification !== "object") return false;
  if (!["independent", "source-tagged"].includes(verification.status)) {
    return false;
  }
  if (
    typeof verification.method !== "string" ||
    !verification.method.trim()
  ) {
    return false;
  }
  if (typeof verification.source !== "string" || !verification.source.trim()) {
    return false;
  }
  return /^\d{4}-\d{2}-\d{2}/.test(String(verification.checkedAt ?? ""));
}

function error(errors, family, id, code, detail) {
  errors.push({ family, id: String(id ?? ""), code, detail: detail ?? null });
}

/**
 * A duplicate is the same normalized name at the same point in one family.
 * A shared point alone is not a duplicate: a trailhead and its route, a park
 * and its summit, or the A and B stages of an out-and-back are distinct,
 * separately sourced records.
 */
function identityKey(name, lat, lon, suffix) {
  return `${normalizeIdentity(name)}|${Number(lat).toFixed(5)},${Number(lon).toFixed(5)}|${suffix}`;
}

function duplicateErrors(errors, family, records) {
  const byIdentity = new Map();
  for (const record of records) {
    const key = identityKey(record.name, record.lat, record.lon, record.suffix);
    const existing = byIdentity.get(key);
    if (existing) {
      error(
        errors,
        family,
        record.id,
        "duplicate_identity",
        `same name and point as ${existing}`,
      );
    } else {
      byIdentity.set(key, record.id);
    }
  }
}

function duplicateSlugErrors(errors, family, ids) {
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) {
      error(errors, family, id, "duplicate_id", "the same id appears twice");
    }
    seen.add(id);
  }
}

/**
 * Activity records: four L2 chunks per category under public/data/activity.
 */
export function validateActivityPlaces(root) {
  const errors = [];
  const places = [];
  const citations = {};
  const dir = path.join(root, "public", "data", "activity");

  for (const group of ACTIVITY_GROUPS) {
    for (let chunk = 0; chunk < ACTIVITY_CHUNK_COUNT; chunk += 1) {
      const file = path.join(dir, group, `${chunk}.json`);
      let bundle;
      try {
        bundle = readJson(file);
      } catch {
        error(errors, "activity", group, "missing_bundle", file);
        continue;
      }
      if (!bundle || !Array.isArray(bundle.places)) {
        error(
          errors,
          "activity",
          group,
          "malformed_bundle",
          `chunk ${chunk}: places is not an array`,
        );
        continue;
      }

      for (const place of bundle.places) {
        if (!place || typeof place !== "object" || Array.isArray(place)) {
          error(errors, "activity", group, "malformed_record", "record is not an object");
          continue;
        }
        const id = typeof place.slug === "string" ? place.slug : "(unknown)";
        if (typeof place.slug !== "string" || !place.slug.trim()) {
          error(errors, "activity", id, "missing_id", null);
        }
        if (typeof place.name !== "string" || !place.name.trim()) {
          error(errors, "activity", id, "missing_name", null);
        }
        if (!coordinatesValid(place.lat, place.lon)) {
          error(
            errors,
            "activity",
            id,
            "invalid_coordinates",
            `${place.lat}, ${place.lon}`,
          );
        }
        if (!Array.isArray(place.activities) || place.activities.length === 0) {
          error(errors, "activity", id, "missing_activity", null);
        } else {
          for (const activity of place.activities) {
            if (!ACTIVITY_IDS.has(activity)) {
              error(errors, "activity", id, "unknown_activity", String(activity));
            }
          }
        }

        const sources = Array.isArray(place.sources)
          ? place.sources.filter(
              (source) =>
                source && citationUrlIsResolvable(source.url),
            )
          : [];
        if (sources.length === 0) {
          error(errors, "activity", id, "missing_source", null);
        } else {
          const label = String(sources[0].label ?? "unspecified");
          citations[label] = (citations[label] ?? 0) + 1;
        }
        if (!place.verification || typeof place.verification !== "object") {
          error(errors, "activity", id, "missing_verification", null);
        } else if (!activityVerificationValid(place.verification)) {
          error(
            errors,
            "activity",
            id,
            "invalid_verification",
            JSON.stringify({
              status: place.verification.status ?? null,
              method: place.verification.method ?? null,
              source: place.verification.source ?? null,
              checkedAt: place.verification.checkedAt ?? null,
            }),
          );
        }

        places.push({
          id,
          name: place.name,
          lat: place.lat,
          lon: place.lon,
        });
      }
    }
  }

  duplicateSlugErrors(errors, "activity", places.map((place) => place.id));
  duplicateErrors(errors, "activity", places);

  return {
    family: "activity",
    category: "activities",
    checked: places.length,
    errors,
    citations,
    exceptions: [],
  };
}

/**
 * Climbing records: the shards the climbing loader fetches. Audit code 0 rows
 * stay in the source as quarantine evidence and are not shipped as places.
 */
export function validateClimbingSpots(root) {
  const errors = [];
  const places = [];
  const dir = path.join(root, "data", "climbing-spots");
  let containers = 0;
  let urlCitations = 0;
  let openBetaCitations = 0;
  let checked = 0;
  const gate = verifiedSets(root);

  let files;
  try {
    files = readdirSync(dir)
      .filter((file) => /^\d+\.json$/.test(file))
      .sort((left, right) => Number(left.split(".")[0]) - Number(right.split(".")[0]));
  } catch {
    error(errors, "climbing", "shards", "missing_shards", dir);
    return { family: "climbing", category: "climbing", checked, errors, citations: {}, exceptions: [] };
  }

  for (const file of files) {
    let rows;
    try {
      rows = readJson(path.join(dir, file));
    } catch {
      error(errors, "climbing", file, "malformed_shard", null);
      continue;
    }
    if (!Array.isArray(rows)) {
      error(errors, "climbing", file, "malformed_shard", "not an array");
      continue;
    }
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 13) {
        error(errors, "climbing", file, "malformed_record", null);
        continue;
      }
      const key = String(row[1]);
      if (gate && !gate.climbing.has(key)) continue;
      const auditCode = row[10];
      if (auditCode === 0) continue;
      checked += 1;
      const id = key || "(unknown)";
      if (!CLIMBING_KEY.test(key)) {
        error(errors, "climbing", id, "invalid_source_key", key);
      }
      if (![1, 2, 3].includes(auditCode)) {
        error(errors, "climbing", id, "unknown_audit_code", String(auditCode));
      }
      if (typeof row[0] !== "string" || !row[0].trim()) {
        error(errors, "climbing", id, "missing_name", null);
      }
      if (!CLIMBING_KINDS.has(row[6])) {
        error(errors, "climbing", id, "unknown_kind", String(row[6]));
      }
      if (!Array.isArray(row[9])) {
        error(errors, "climbing", id, "malformed_disciplines", null);
      } else {
        for (const entry of row[9]) {
          if (!Array.isArray(entry) || !CLIMBING_DISCIPLINES.has(entry[0])) {
            error(errors, "climbing", id, "unknown_discipline", JSON.stringify(entry));
          }
        }
      }

      const hasCoordinate = coordinatesValid(row[4], row[5]);
      const childBuckets = Array.isArray(row[8]) ? row[8] : [];
      if (!hasCoordinate) {
        if (childBuckets.length > 0) {
          /* A hierarchy node: it organizes published children and is not
             itself a place the map can draw. */
          containers += 1;
        } else {
          error(
            errors,
            "climbing",
            id,
            "invalid_coordinates",
            `${row[4]}, ${row[5]}`,
          );
        }
      }

      const citationUrl = climbingCitationUrl(row);
      if (!citationUrl || !citationUrlIsResolvable(citationUrl)) {
        /* A dataset id is not a page. Unverified OpenBeta UUID rows are
           quarantined by the audit; this guard fails loudly if one is shipped. */
        error(errors, "climbing", id, "missing_source", null);
      } else {
        urlCitations += 1;
        if (citationUrl.includes("openbeta.io/area/")) openBetaCitations += 1;
      }

      if (hasCoordinate) {
        places.push({ id, name: row[0], lat: row[4], lon: row[5] });
      }
    }
  }

  duplicateErrors(errors, "climbing", places);

  return {
    family: "climbing",
    category: "climbing",
    checked,
    errors,
    citations: { url: urlCitations, openBetaArea: openBetaCitations },
    exceptions: containers
      ? [
          {
            code: "hierarchy_container_without_coordinate",
            count: containers,
            detail:
              "OpenBeta hierarchy nodes with published children; they organize places and are not drawn as destinations.",
          },
        ]
      : [],
  };
}

/**
 * Cave records: published entrances are audit class 0/1/6 with open access.
 */
export function validateCaves(root) {
  const errors = [];
  const places = [];
  const dir = path.join(root, "data", "caves");
  let checked = 0;
  const countedSystems = new Set();
  const gate = verifiedSets(root);

  let files;
  try {
    files = readdirSync(dir).filter((file) => /^\d+\.json$/.test(file));
  } catch {
    error(errors, "cave", "shards", "missing_shards", dir);
    return { family: "cave", category: "caves", checked, errors, citations: {}, exceptions: [] };
  }

  for (const file of files) {
    let rows;
    try {
      rows = readJson(path.join(dir, file));
    } catch {
      error(errors, "cave", file, "malformed_shard", null);
      continue;
    }
    if (!Array.isArray(rows)) {
      error(errors, "cave", file, "malformed_shard", "not an array");
      continue;
    }
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 26) {
        error(errors, "cave", file, "malformed_record", null);
        continue;
      }
      if (gate && !gate.cave.has(String(row[19]))) continue;
      const auditCode = row[22];
      const accessCode = row[23];
      const published =
        CAVE_AUDIT_PUBLISHED.has(auditCode) && accessCode === CAVE_ACCESS_OPEN;
      if (!published) continue;
      /* The shipped unit is the cave system; one system can contribute
         several entrance rows. Count the system once, not once per entrance. */
      const systemKey = String(row[19]);
      if (!countedSystems.has(systemKey)) {
        countedSystems.add(systemKey);
        checked += 1;
      }
      const key = String(row[1]);
      const id = key || "(unknown)";
      if (!CAVE_KEY.test(key)) {
        error(errors, "cave", id, "invalid_source_key", key);
      }
      /* An unnamed entrance is a real entrance of a named cave system; the
         system name is the citable display identity. */
      const name =
        typeof row[0] === "string" && row[0].trim()
          ? row[0]
          : typeof row[21] === "string"
            ? row[21]
            : "";
      if (!name.trim()) {
        error(errors, "cave", id, "missing_name", null);
      }
      if (!coordinatesValid(row[3], row[4])) {
        error(errors, "cave", id, "invalid_coordinates", `${row[3]}, ${row[4]}`);
      }

      const citation = caveCitation(row);
      if (!citation) {
        error(errors, "cave", id, "missing_source", null);
      }

      places.push({ id, name, lat: row[3], lon: row[4] });
    }
  }

  duplicateErrors(errors, "cave", places);

  return {
    family: "cave",
    category: "caves",
    checked,
    errors,
    citations: {},
    exceptions: [],
  };
}

function wikipediaTagUrl(tag) {
  const raw = String(tag ?? "").trim();
  if (!raw) return null;
  const separator = raw.indexOf(":");
  const language = separator > 0 ? raw.slice(0, separator) : "en";
  const title = separator > 0 ? raw.slice(separator + 1) : raw;
  if (!title || !/^[a-z][a-z-]{1,11}$/i.test(language)) return null;
  return `https://${language.toLowerCase()}.wikipedia.org/wiki/${encodeURIComponent(
    title.replace(/ /g, "_"),
  )}`;
}

function wikidataItemUrl(qid) {
  const raw = String(qid ?? "").trim();
  return /^Q\d+$/.test(raw) ? `https://www.wikidata.org/wiki/${raw}` : null;
}

function caveCitation(row) {
  const osmType = row[11];
  const osmId = row[12];
  if (
    typeof osmType === "string" &&
    /^(?:node|way|relation)$/.test(osmType) &&
    Number.isFinite(osmId)
  ) {
    return `https://www.openstreetmap.org/${osmType}/${osmId}`;
  }
  return (
    wikipediaTagUrl(row[9]) ??
    wikidataItemUrl(row[10]) ??
    wikidataItemUrl(row[25]) ??
    (citationUrlIsResolvable(row[8]) ? row[8] : null)
  );
}

/**
 * Peak records: the compiled catalogue module the pages import.
 */
export async function validatePeaks(root) {
  const errors = [];
  const places = [];
  const module = await importBundledModule(
    root,
    "published-pois-peaks",
    'export { PEAKS, UNPLACEABLE_PEAKS } from "./src/data/catalogue.ts";',
  );
  const peaks = Array.isArray(module.PEAKS) ? module.PEAKS : [];
  const unplaceable = Array.isArray(module.UNPLACEABLE_PEAKS)
    ? module.UNPLACEABLE_PEAKS
    : [];

  for (const peak of peaks) {
    const id = typeof peak?.slug === "string" ? peak.slug : "(unknown)";
    if (typeof peak?.slug !== "string" || !peak.slug.trim()) {
      error(errors, "peak", id, "missing_id", null);
    }
    if (typeof peak?.name !== "string" || !peak.name.trim()) {
      error(errors, "peak", id, "missing_name", null);
    }
    if (!coordinatesValid(peak?.lat, peak?.lon)) {
      error(errors, "peak", id, "invalid_coordinates", `${peak?.lat}, ${peak?.lon}`);
    }
    const sources = [peak?.sourceUrl, peak?.elevationSourceUrl, peak?.osmUrl].filter(
      citationUrlIsResolvable,
    );
    if (sources.length === 0) {
      error(errors, "peak", id, "missing_source", null);
    }
    places.push({ id, name: peak?.name, lat: peak?.lat, lon: peak?.lon });
  }

  for (const peak of unplaceable) {
    if (coordinatesValid(peak?.lat, peak?.lon)) {
      error(
        errors,
        "peak",
        peak?.slug,
        "unexpected_coordinate",
        "listed as unplaceable but carries a coordinate",
      );
    }
  }

  duplicateSlugErrors(errors, "peak", places.map((place) => place.id));
  duplicateErrors(errors, "peak", places);

  return {
    family: "peak",
    category: "peaks",
    checked: places.length,
    errors,
    citations: {},
    exceptions: unplaceable.length
      ? [
          {
            code: "publisher_sub_summit_without_coordinate",
            count: unplaceable.length,
            detail:
              "UIAA sub-summits whose publisher list publishes no coordinate; they are kept out of the shipped peak catalogue.",
          },
        ]
      : [],
  };
}

/** Validate every shipped POI family and return all rule failures. */
export async function validatePublishedCatalogue(root) {
  const activity = validateActivityPlaces(root);
  const climbing = validateClimbingSpots(root);
  const cave = validateCaves(root);
  const peak = await validatePeaks(root);
  const families = { activity, climbing, cave, peak };
  const errors = Object.values(families).flatMap((family) => family.errors);
  const counts = {
    recordsChecked: Object.values(families).reduce(
      (total, family) => total + family.checked,
      0,
    ),
    exactUrlCitations:
      (activity.checked ?? 0) +
      (climbing.citations.url ?? 0) +
      (cave.checked ?? 0) +
      (peak.checked ?? 0),
    openBetaAreaCitations: climbing.citations.openBetaArea ?? 0,
    hierarchyContainers: (climbing.exceptions ?? []).reduce(
      (total, exception) =>
        exception.code === "hierarchy_container_without_coordinate"
          ? total + exception.count
          : total,
      0,
    ),
    excludedUnplaceablePeaks: (peak.exceptions ?? []).reduce(
      (total, exception) =>
        exception.code === "publisher_sub_summit_without_coordinate"
          ? total + exception.count
          : total,
      0,
    ),
  };
  counts.publishedRecords = counts.recordsChecked;
  counts.placeablePois =
    counts.recordsChecked - counts.hierarchyContainers;

  return {
    valid: errors.length === 0,
    errors,
    families,
    counts,
  };
}
