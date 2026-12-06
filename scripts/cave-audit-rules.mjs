/**
 * Deterministic audit rules for the existing cave catalogue.
 *
 * These rules describe evidence in the source record; they do not inspect the
 * cave, prove access, or claim that a destination is safe. The classifications
 * are automated. Ambiguous and sensitive records are suppressed for human
 * review rather than published.
 */

export const AUDIT_VERSION = 2;

export const AUDIT_CLASSES = [
  {
    code: 0,
    key: "verified_destination",
    label: "Destination evidence",
    description:
      "Specific name, stable source identity, external reference and visitor-oriented source data.",
  },
  {
    code: 1,
    key: "verified_cave",
    label: "Credible cave identity",
    description:
      "Specific name and a stable OSM id or external reference, without enough evidence to establish destination status.",
  },
  {
    code: 2,
    key: "needs_review",
    label: "Needs review",
    description:
      "Missing stable identity, uncertain grouping or a co-located identity conflict.",
  },
  {
    code: 3,
    key: "duplicate",
    label: "Duplicate",
    description: "Repeats an already-identified cave or entrance.",
  },
  {
    code: 4,
    key: "invalid",
    label: "Invalid",
    description:
      "No usable cave name, a generic name, bad coordinates, or evidence that the feature is not a cave.",
  },
  {
    code: 5,
    key: "sensitive",
    label: "Sensitive",
    description:
      "The source explicitly describes a closure, private access, protected bat habitat, archaeology or cultural sensitivity.",
  },
  {
    code: 6,
    key: "guided_caving",
    label: "Guided caving",
    description:
      "Published cave with explicit source text for an established guided tour, ranger-guided visit or guided caving trip.",
  },
];

export const PUBLISHED_CODES = new Set([0, 1, 6]);

const BY_CODE = new Map(AUDIT_CLASSES.map((entry) => [entry.code, entry]));
const BY_KEY = new Map(AUDIT_CLASSES.map((entry) => [entry.key, entry]));

export function auditClassForCode(code) {
  return BY_CODE.get(Number(code)) ?? BY_CODE.get(4);
}

export function auditClassForKey(key) {
  return BY_KEY.get(key) ?? BY_CODE.get(4);
}

export function isPublishedAuditCode(code) {
  return PUBLISHED_CODES.has(Number(code));
}

/**
 * Evidence for a discoverable guided caving offering, not a general access
 * note. “Self guided” is deliberately not a match.
 */
const GUIDED_CAVING =
  /\bguided\s+(?:cave\s+)?(?:tours?|trips?|visits?|caving)\b|\branger[- ]guided\b/i;

export function guidedCavingReason(caves) {
  const text = caves
    .map((cave) => cave.description ?? "")
    .join("\n");
  return GUIDED_CAVING.test(text)
    ? "Source describes an established guided cave tour or visit."
    : null;
}

/**
 * Guided caving is still a public-access cave record, but it gets its own
 * primary caving discipline so all three counts remain mutually exclusive.
 */
export function applyGuidedCavingClass(result, caves) {
  if (result.code !== 0 && result.code !== 1) return result;
  if (!caves.some((cave) => cave.accessCode === 0)) return result;
  const reason = guidedCavingReason(caves);
  return reason ? { ...result, code: 6, reason } : result;
}

/** Lower-case, accent-free name used only for audit comparisons. */
export function normalizeAuditName(name) {
  return String(name ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generic terms that describe a feature class rather than a distinct cave.
 * The list is intentionally multilingual; a specific name such as
 * "Grotte des Fées" or "Bat Cave" is not generic.
 */
const GENERIC_NAMES = new Set(
  [
    "cave",
    "caves",
    "cavern",
    "caverns",
    "cave entrance",
    "cave entrance area",
    "grotte",
    "grotta",
    "gruta",
    "grutas",
    "grote",
    "cueva",
    "cuevas",
    "cova",
    "coves",
    "grot",
    "грот",
    "grotto",
    "shpella",
    "spella",
    "bunker",
    "bunker entrance",
    "hole",
    "rock shelter",
    "rockshelter",
    "abri",
    "abrigo",
    "shelter",
    "felsdach",
    "overhang",
    "tunnel",
    "tunel",
    "mine",
    "mine entrance",
    "pothole",
    "swallet",
    "resurgence",
    "sinkhole",
    "aven",
    "baume",
    "previs",
    "převis",
    "sima",
    "boca mina",
    "galleria",
    "gallery",
    "quarry",
    "carriere",
    "carrière",
    "shaft",
    "adit",
    "spring",
    "well",
    "arch",
    "bridge",
  ].map(normalizeAuditName),
);

const NUMBERED_GENERIC =
  /^(?:cave|cavern|grotte|grotta|gruta|cueva|cova|grot|грот|galleria|gallery|tunnel|tunel|mine|quarry|carriere|shaft|adit|sinkhole|swallet|spring|well|arch|bridge|shelter|rock|bunker|hole|aven|baume|previs|sima|boca mina)\s*(?:#|no|nr|num|number)?\s*\d*$/;

export function isGenericCaveName(name) {
  const normalized = normalizeAuditName(name);
  if (!normalized || normalized === "unnamed cave") return true;
  if (GENERIC_NAMES.has(normalized)) return true;
  return NUMBERED_GENERIC.test(normalized);
}

const CAVE_WORD =
  /\b(?:cave|cavern|grotte|grotta|gruta|cueva|cova|grot|грот|shpella|jaskyňa|jaskyna|peștera|pestera|jama|höhle|hohle|gouffre|aven|sima|baume|abri|rockshelter|shelter|cenote)\b/iu;
const NON_CAVE_WORD =
  /\b(?:mine|quarry|carriere|carrière|tunnel|tunel|galleria|gallery|shaft|adit|bunker|boca mina)\b/iu;

/**
 * Evidence that the feature is a mine, quarry, tunnel or other non-cave.
 * A name that also says "cave" is left for the name/evidence rules.
 */
export function nonCaveReason(name, description) {
  const text = `${name ?? ""} ${description ?? ""}`;
  if (/\bnot\s+(?:a|an)\s+(?:cave|cavern)\b/i.test(text)) {
    return "Source says this is not a cave.";
  }
  if (/\bez da haitzuloa\b/i.test(text)) {
    return "Source says this is not a cave.";
  }
  if (/\bno es una (?:cueva|caverna)\b/i.test(text)) {
    return "Source says this is not a cave.";
  }
  if (/\bce n'est pas une grotte\b/i.test(text)) {
    return "Source says this is not a cave.";
  }
  if (
    /\b(?:former|old|ancient|ancienne|ancien|abandoned)\s+(?:mine|quarry)\b/i.test(
      text,
    )
  ) {
    return "Source describes a former mine or quarry.";
  }
  if (/\b(?:mine|quarry)\s+(?:workings|entrance|shaft|adit)\b/i.test(text)) {
    return "Source describes mine or quarry workings.";
  }
  if (/\bflooded quarry workings\b/i.test(text)) {
    return "Source describes flooded quarry workings.";
  }
  if (
    /\b(?:artificial|man-made|man made)\s+(?:cave|cavern|grotto)\b/i.test(text)
  ) {
    return "Source describes an artificial feature.";
  }
  if (
    !CAVE_WORD.test(name ?? "") &&
    NON_CAVE_WORD.test(name ?? "")
  ) {
    return "Name identifies a mine, quarry, tunnel or gallery rather than a cave.";
  }
  return null;
}

const SENSITIVE_PATTERNS = [
  [/\bclosed\b|\bclosure\b/i, "Source describes the cave as closed."],
  [/\bprivate\b/i, "Source describes private access."],
  [/\bno (?:public )?access\b/i, "Source describes no public access."],
  [
    /\bbat (?:colony|colonies|habitat|hibernacula|protection)\b/i,
    "Source describes a protected bat habitat.",
  ],
  [
    /\barchaeological (?:site|reserve|importance)\b/i,
    "Source describes archaeological sensitivity.",
  ],
  [/\bsacred\b/i, "Source describes cultural or sacred sensitivity."],
  [/\btribal\b/i, "Source describes tribal or burial sensitivity."],
  [/\brestricted access\b/i, "Source describes restricted access."],
];

export function sensitivityReason(name, description) {
  const text = `${name ?? ""} ${description ?? ""}`;
  for (const [pattern, reason] of SENSITIVE_PATTERNS) {
    if (pattern.test(text)) return reason;
  }
  return null;
}

function validCoordinate(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/** Great-circle distance in kilometres. */
export function caveDistanceKm(left, right) {
  const radians = Math.PI / 180;
  const dLat = (right.lat - left.lat) * radians;
  const dLon = (right.lon - left.lon) * radians;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(left.lat * radians) *
      Math.cos(right.lat * radians) *
      Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function caveGroupSpreadKm(records) {
  let maximum = 0;
  for (let left = 0; left < records.length; left += 1) {
    for (let right = left + 1; right < records.length; right += 1) {
      const distance = caveDistanceKm(records[left], records[right]);
      if (distance > maximum) maximum = distance;
    }
  }
  return maximum;
}

function hasOsmId(record) {
  return (
    ["node", "way", "relation"].includes(record.osmType) &&
    Number.isSafeInteger(record.osmId) &&
    record.osmId > 0
  );
}

function hasReference(record) {
  return Boolean(record.website || record.wikipedia || record.wikidata);
}

function hasVisitorData(record) {
  return Boolean(
    record.website ||
      record.operator ||
      record.openingHours ||
      record.phone ||
      record.address ||
      record.wheelchair ||
      record.capacity !== null,
  );
}

/** A Wikipedia/Wikidata tag shared by every entrance in the group. */
function hasSharedReference(records) {
  if (records.length < 2) return false;
  const sets = records.map(
    (record) =>
      new Set(
        [
          record.wikipedia ? `w:${record.wikipedia.toLowerCase()}` : null,
          record.wikidata ? `d:${record.wikidata}` : null,
        ].filter(Boolean),
      ),
  );
  const tags = new Set(sets.flatMap((set) => [...set]));
  return [...tags].some((tag) => sets.every((set) => set.has(tag)));
}

/**
 * Classify one grouped cave record.
 *
 * `coLocated` means another system has the same rounded entrance coordinate.
 * `duplicate` means the caller found a confirmed source identity repeat.
 */
export function classifyCaveGroup(records, options = {}) {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      code: 4,
      key: "invalid",
      reason: "Group has no entrance records.",
      spreadKm: 0,
    };
  }

  const first = records[0];
  const name = String(first.systemName || first.name || "").trim();
  const description = records
    .map((record) => record.description || "")
    .filter(Boolean)
    .join(" ");
  const spreadKm = caveGroupSpreadKm(records);
  const osm = records.some(hasOsmId);
  /* A matched Wikidata show-cave item is an external reference even when the
     OSM extract published no element id and the row carried no link. */
  const reference = records.some(hasReference) || Boolean(options.showCaveQid);
  const visitor = records.some(hasVisitorData);
  const sharedReference = hasSharedReference(records);
  const nameOnlyGroup = records.length > 1 && !sharedReference;
  const coordinates = records.every((record) =>
    validCoordinate(record.lat, record.lon),
  );
  const country = records.every(
    (record) => typeof record.country === "string" && record.country.trim(),
  );
  const stableIdentity = osm || reference;

  const result = (code, reason) => ({
    code,
    key: auditClassForCode(code).key,
    reason,
    spreadKm,
    flags: {
      osm,
      reference,
      visitor,
      sharedReference,
      nameOnlyGroup,
      coLocated: Boolean(options.coLocated),
      duplicate: Boolean(options.duplicate),
      entrances: records.length,
    },
  });

  if (!coordinates) {
    return result(4, "Coordinates are invalid.");
  }
  if (!country) {
    return result(4, "Country is missing.");
  }
  if (!name || normalizeAuditName(name) === "unnamed cave") {
    return result(4, "No usable cave name.");
  }
  if (isGenericCaveName(name)) {
    return result(4, "The name is a generic cave term, not a distinct identity.");
  }
  const nonCave = nonCaveReason(name, description);
  if (nonCave) return result(4, nonCave);
  const sensitive = sensitivityReason(name, description);
  if (sensitive) return result(5, sensitive);
  if (options.duplicate) {
    return result(3, "Confirmed source identity repeat.");
  }
  if (!stableIdentity) {
    return result(
      2,
      "No OSM element id or external reference to support a stable identity.",
    );
  }
  if (spreadKm > 10) {
    return result(
      2,
      `Grouped entrances span ${spreadKm.toFixed(1)} km; the group is too wide to treat as one cave without review.`,
    );
  }
  if (nameOnlyGroup && spreadKm > 2) {
    return result(
      2,
      `Name-only grouping spans ${spreadKm.toFixed(1)} km; entrance membership is uncertain.`,
    );
  }
  if (options.coLocated && !options.showCaveQid) {
    return result(
      2,
      "Shares an exact coordinate with another named cave record; identity is unresolved.",
    );
  }
  if (reference && visitor) {
    return result(
      0,
      "Specific name, stable source identity, external reference and visitor-oriented source data.",
    );
  }
  return result(
    1,
    osm
      ? "Specific name and a stable OSM element id, without destination evidence."
      : options.showCaveQid
        ? "Specific name and a matched Wikidata show-cave item, without destination evidence."
        : "Specific name and an external reference, without destination evidence.",
  );
}

/** Counts for metadata and the audit report. */
export function summarizeCaveAudit(caves, systems) {
  const classCounts = new Map(
    AUDIT_CLASSES.map((entry) => [
      entry.key,
      { systems: 0, entrances: 0 },
    ]),
  );
  const accessCounts = {
    open: { systems: 0, entrances: 0 },
    unknown: { systems: 0, entrances: 0 },
    closed: { systems: 0, entrances: 0 },
  };
  const systemClass = new Map(
    systems.map((system) => [system.key, system.auditKey]),
  );
  const systemEntrances = new Map(
    systems.map((system) => [system.key, system.count]),
  );

  for (const cave of caves) {
    const key = auditClassForCode(cave.auditCode).key;
    const entry = classCounts.get(key);
    entry.entrances += 1;
    const access = accessCounts[cave.accessKey];
    if (access) access.entrances += 1;
  }
  for (const system of systems) {
    const entry = classCounts.get(system.auditKey);
    if (entry) entry.systems += 1;
    else {
      // Defensive: an unknown system class is treated as invalid.
      classCounts.get("invalid").systems += 1;
    }
    const access = accessCounts[system.accessKey];
    if (access) access.systems += 1;
  }

  /* Public means both an admitted identity and positive public-access
     evidence. Suppressed rows keep their identity class for review. */
  const published = caves.filter(
    (cave) => isPublishedAuditCode(cave.auditCode) && cave.accessKey === "open",
  );
  const publishedSystemKeys = new Set(published.map((cave) => cave.systemKey));
  const publishedCountries = new Set(published.map((cave) => cave.country));
  const countries = new Set(caves.map((cave) => cave.country));

  const publishedClassCounts = new Map(
    [0, 1, 6].map((code) => [
      auditClassForCode(code).key,
      { systems: 0, entrances: 0 },
    ]),
  );
  for (const cave of published) {
    const entry = publishedClassCounts.get(auditClassForCode(cave.auditCode).key);
    if (entry) entry.entrances += 1;
  }
  for (const system of systems) {
    if (system.accessKey !== "open") continue;
    const entry = publishedClassCounts.get(system.auditKey);
    if (entry) entry.systems += 1;
  }

  return {
    classes: Object.fromEntries(
      [...classCounts.entries()].map(([key, value]) => [key, value]),
    ),
    access: accessCounts,
    publishedClasses: Object.fromEntries(
      [...publishedClassCounts.entries()].map(([key, value]) => [key, value]),
    ),
    rawSystems: systems.length,
    rawEntrances: caves.length,
    rawCountries: countries.size,
    publishedSystems: publishedSystemKeys.size,
    publishedEntrances: published.length,
    publishedCountries: publishedCountries.size,
    systemEntrances,
  };
}

