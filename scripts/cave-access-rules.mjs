/**
 * Deterministic public-access rules for the cave catalogue.
 *
 * The OSM extract carries no access field. Its `opening_hours=24/7`, wheelchair
 * tags and websites appear on wild caves and even non-caves, so none of them is
 * treated as proof that a cave is open to the public. The one source field that
 * states managed public access is Wikidata's `show cave` class (Q2232001):
 * "cave managed by an organization and made accessible to the general public,
 * usually for an entrance fee". Explicit visitor text in the OSM record is the
 * second form of evidence. Everything else is `unknown` and stays suppressed.
 *
 * The rules never infer access from a nearby entrance. A show cave is matched
 * to an existing record only by its Wikidata item, by a name or alias within
 * 2 km, or by an entrance within 100 m. A show cave with no entrance within
 * 2 km is added as its own record; one that is 100 m–2 km away is listed as
 * unresolved rather than merged on a guess.
 */
import { createHash } from "node:crypto";
import {
  caveDistanceKm,
  isGenericCaveName,
  normalizeAuditName,
} from "./cave-audit-rules.mjs";

export const ACCESS_VERSION = 1;
export const SHOW_CAVE_QID = "Q2232001";

export const ACCESS_CLASSES = [
  {
    code: 0,
    key: "open",
    label: "Open to the public",
    description:
      "A Wikidata show-cave item, or explicit source text describing public or guided access.",
  },
  {
    code: 1,
    key: "unknown",
    label: "Access not established",
    description:
      "The source carries no evidence that the cave is open to the public.",
  },
  {
    code: 2,
    key: "closed",
    label: "Closed or restricted",
    description:
      "The source explicitly describes a closure, private access, a lock, a permit or a restriction.",
  },
];

const BY_CODE = new Map(ACCESS_CLASSES.map((entry) => [entry.code, entry]));
const BY_KEY = new Map(ACCESS_CLASSES.map((entry) => [entry.key, entry]));

export function accessClassForCode(code) {
  return BY_CODE.get(Number(code)) ?? BY_CODE.get(1);
}

export function accessClassForKey(key) {
  return BY_KEY.get(key) ?? BY_CODE.get(1);
}

export function isPublishedAccessCode(code) {
  return Number(code) === 0;
}

/*
 * A closure or restriction in the source always wins, even over a show-cave
 * class. "Gated entrance, paying customers only" is not a closure; a locked
 * gate, a permit requirement or "not open to the public" is.
 */
const CLOSED_PATTERNS = [
  [/\bclosed to the (?:public|visitor|visitors)\b/iu, "The source says the cave is closed to the public."],
  [/\bno public access\b/iu, "The source says there is no public access."],
  [/\bnot open to (?:the )?public\b/iu, "The source says the cave is not open to the public."],
  [/\bprivate (?:access|property|land)\b/iu, "The source describes private access or land."],
  [/\brestricted access\b/iu, "The source describes restricted access."],
  [/\baccess (?:is )?(?:restricted|locked)\b/iu, "The source says access is restricted or locked."],
  [/\baccess (?:is )?(?:by permit|by permission)\b/iu, "The source says access needs a permit or permission."],
  [/\bpermit (?:is )?required\b/iu, "The source says a permit is required."],
  [/\bpermission (?:is )?(?:required|needed)\b/iu, "The source says permission is required."],
  [/\b(?:cave|entrance|gate|door) (?:is )?locked\b/iu, "The source says the entrance is locked."],
  [/\bentrance (?:is )?(?:blocked|sealed|barred)\b/iu, "The source says the entrance is blocked."],
  [/\bentry (?:is )?(?:prohibited|forbidden)\b/iu, "The source says entry is prohibited."],
  [/\bno entry\b/iu, "The source says there is no entry."],
  [/\bopen to the public\s*[:=-]\s*no\b/iu, "The source says it is not open to the public."],
  [/\blocked (?:cave|entrance)\b/iu, "The source says the cave or entrance is locked."],
];

/* Administrative and commemorative features can carry a cave photograph and a
   show-cave item without being a cave. "Cathedral Caverns" is a cave, so a
   lone building word is not enough; the terms below name a park, reserve,
   cemetery or other container. */
const NON_CAVE_FEATURE =
  /\b(state park|national park|provincial park|territorial park|nature park|state reserve|nature reserve|preserve|recreation area|historic park|historic site|heritage site|cemetery|memorial|monument|museum|visitor cent(?:re|er)|zoo|botanical garden)\b/iu;
const NATURAL_ARCH = /^(?:the )?natural (?:bridge|arch)$/iu;

export function isNonCaveFeatureName(name) {
  const text = String(name ?? "").trim();
  return NON_CAVE_FEATURE.test(text) || NATURAL_ARCH.test(text);
}

const OPEN_PATTERNS = [
  [/\bshow\s?cave\b/iu, "The source calls it a show cave."],
  [/\btourist\s?cave\b/iu, "The source calls it a tourist cave."],
  [/\bcommercial\s?cave\b/iu, "The source calls it a commercial cave."],
  [/\bschauh(?:ö|o)hle\b/iu, "The source calls it a show cave."],
  [/\bgrotte touristique\b/iu, "The source calls it a tourist cave."],
  [/\bopen to the public\b/iu, "The source says it is open to the public."],
  [/\bopen to visitors\b/iu, "The source says it is open to visitors."],
  [/\bpublic (?:tours|access|visits)\b/iu, "The source describes public access or tours."],
  [/\bguided (?:public )?tours?\b/iu, "The source describes guided tours."],
  [/\branger-guided tours?\b/iu, "The source describes ranger-guided tours."],
  [/\btours? (?:are|is) (?:offered|available|given|run)\b/iu, "The source says tours are offered."],
  [/\bfree (?:entry|admission|access)\b/iu, "The source describes free entry."],
  [/\bfree of charge\b/iu, "The source describes free entry."],
  [/\bentrance fee\b/iu, "The source describes an entrance fee."],
  [/\badmission (?:fee|charge)\b/iu, "The source describes an admission charge."],
  [/\bticket (?:office|desk)\b/iu, "The source describes a ticket office."],
  [/\bvisitor (?:centre|center)\b/iu, "The source describes a visitor centre."],
  [/\billuminat\b/iu, "The source describes an illuminated cave."],
  [/\bwalkways? (?:have been )?(?:installed|built)\b/iu, "The source describes installed walkways."],
];

/** The feature words a cave name shares across languages; they are not identity. */
const FEATURE_WORDS =
  /\b(caves?|caverns?|grotte|grotta|gruta|cueva|cova|höhle|hohle|jeskyně|jaskyňa|peștera|pestera|barlang|show|tourist|system)\b/g;

/** A name reduced to its distinctive words for a cross-language match. */
export function matchName(value) {
  return normalizeAuditName(value)
    .replace(FEATURE_WORDS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textOf(records) {
  return records
    .flatMap((record) => [
      record.systemName,
      record.name,
      record.description,
      ...(record.altNames ?? []),
    ])
    .filter(Boolean)
    .join(" \n ");
}

function nameMatches(showNames, localNames) {
  for (const show of showNames) {
    if (show.length < 4) continue;
    for (const local of localNames) {
      if (local.length < 4) continue;
      if (show === local) return true;
      if (
        show.length > 6 &&
        local.length > 6 &&
        (local.includes(show) || show.includes(local))
      ) {
        return true;
      }
    }
  }
  return false;
}

function additionKey(record) {
  return (
    "h" +
    createHash("sha1")
      .update(
        `${record.name}|${record.lat.toFixed(6)}|${record.lon.toFixed(6)}|${record.qid}`,
      )
      .digest("hex")
      .slice(0, 12)
  );
}

/**
 * Match the show-cave snapshot to the catalogued systems.
 *
 * Returns the evidence per system, the show caves that are far enough away to
 * be their own record, and the near misses that are not linked to avoid an
 * access claim about a different cave.
 */
export function matchShowCaves({ caves, snapshot, bucketOf }) {
  const groups = new Map();
  for (const cave of caves) {
    if (!groups.has(cave.systemKey)) groups.set(cave.systemKey, []);
    groups.get(cave.systemKey).push(cave);
  }

  const info = new Map();
  for (const [key, records] of groups) {
    const first = records[0];
    const names = new Set();
    for (const record of records) {
      for (const value of [
        record.systemName,
        record.name,
        ...(record.altNames ?? []),
      ]) {
        const name = matchName(value);
        if (name.length >= 4) names.add(name);
      }
    }
    info.set(key, {
      key,
      name: first.systemName || first.name || "Unnamed cave",
      country: first.country,
      lat: first.lat,
      lon: first.lon,
      names: [...names],
      nonCave: isNonCaveFeatureName(first.systemName || first.name),
      points: records.map((record) => ({ lat: record.lat, lon: record.lon })),
    });
  }

  const CELL = 0.05;
  const grid = new Map();
  for (const system of info.values()) {
    const cell = `${Math.floor(system.lat / CELL)}:${Math.floor(system.lon / CELL)}`;
    if (!grid.has(cell)) grid.set(cell, []);
    grid.get(cell).push(system);
  }

  function nearby(point) {
    const found = [];
    const latCell = Math.floor(point.lat / CELL);
    const lonCell = Math.floor(point.lon / CELL);
    for (let dLat = -1; dLat <= 1; dLat += 1) {
      for (let dLon = -1; dLon <= 1; dLon += 1) {
        for (const system of grid.get(`${latCell + dLat}:${lonCell + dLon}`) ?? []) {
          let nearest = Infinity;
          for (const candidate of system.points) {
            nearest = Math.min(nearest, caveDistanceKm(point, candidate));
          }
          if (nearest <= 2 && !system.nonCave) found.push({ system, nearest });
        }
      }
    }
    return found;
  }

  const direct = new Map();
  for (const [key, records] of groups) {
    for (const record of records) {
      if (record.wikidata) {
        if (!direct.has(record.wikidata)) direct.set(record.wikidata, []);
        direct.get(record.wikidata).push(key);
      }
    }
  }

  const matches = new Map();
  const additions = [];
  const unresolved = [];
  const seen = new Set();
  let excludedNonCave = 0;
  for (const record of snapshot.records) {
    if (seen.has(record.qid)) continue;
    seen.add(record.qid);

    const directKey = direct
      .get(record.qid)
      ?.find((key) => !info.get(key)?.nonCave);
    if (directKey) {
      if (!matches.has(directKey) || matches.get(directKey).evidence !== "wikidata") {
        matches.set(directKey, {
          qid: record.qid,
          name: record.name,
          evidence: "wikidata",
        });
      }
      continue;
    }

    const point = { lat: record.lat, lon: record.lon };
    const near = nearby(point).sort((left, right) => left.nearest - right.nearest);
    const showNames = [record.name, ...(record.names ?? [])]
      .map(matchName)
      .filter((name) => name.length >= 4);

    let found = null;
    for (const candidate of near) {
      if (nameMatches(showNames, candidate.system.names)) {
        found = { ...candidate, evidence: "name" };
        break;
      }
    }
    if (found) {
      if (!matches.has(found.system.key)) {
        matches.set(found.system.key, {
          qid: record.qid,
          name: record.name,
          evidence: "name",
        });
      }
      continue;
    }

    if (near.length && near[0].nearest <= 0.1) {
      if (!matches.has(near[0].system.key)) {
        matches.set(near[0].system.key, {
          qid: record.qid,
          name: record.name,
          evidence: "coordinate",
        });
      }
      continue;
    }

    if (near.length) {
      unresolved.push({
        qid: record.qid,
        name: record.name,
        country: record.country,
        nearestKm: near[0].nearest,
        nearestKey: near[0].system.key,
        nearestName: near[0].system.name,
      });
      continue;
    }

    /* A park, reserve, cemetery or memorial is not a cave record. */
    if (isNonCaveFeatureName(record.name)) {
      excludedNonCave += 1;
      continue;
    }

    /* No entrance within 2 km: this show cave is missing from the catalogue. */
    const duplicate = additions.find(
      (addition) =>
        caveDistanceKm(point, addition.record) <= 2 &&
        nameMatches(
          showNames,
          [matchName(addition.record.name), ...(addition.record.names ?? []).map(matchName)],
        ),
    );
    if (duplicate) continue;
    additions.push({ record, point });
  }

  const additionsOut = [];
  for (const { record, point } of additions) {
    const key = additionKey(record);
    if (!bucketOf) throw new Error("matchShowCaves needs bucketOf for additions");
    additionsOut.push({
      cave: {
        name: record.name,
        key,
        country: record.country,
        lat: point.lat,
        lon: point.lon,
        elevationM: null,
        description: null,
        altNames: (record.names ?? []).slice(0, 8),
        website: null,
        wikipedia: record.article ? `en:${record.article}` : null,
        wikidata: record.qid,
        osmType: null,
        osmId: null,
        operator: null,
        openingHours: null,
        phone: null,
        address: null,
        wheelchair: null,
        capacity: null,
        systemKey: key,
        systemName: record.name,
        systemBuckets: [bucketOf(key)],
        showCaveQid: record.qid,
      },
      system: {
        key,
        name: record.name,
        country: record.country,
        count: 1,
        lat: point.lat,
        lon: point.lon,
      },
    });
  }

  return {
    matches,
    additions: additionsOut,
    unresolved,
    linkedSystems: matches.size,
    showCaves: seen.size,
    excludedNonCave,
  };
}

/** Classify one system from its records and the matched show-cave item. */
export function classifyCaveAccess({ records, match }) {
  const text = textOf(records);
  const displayName = records[0]?.systemName || records[0]?.name || "";
  if (isNonCaveFeatureName(displayName)) {
    return {
      ...accessClassForKey("unknown"),
      reason:
        "The source record names a park, reserve, cemetery or other non-cave feature, so public access is not established for a cave.",
      evidence: null,
      qid: match?.qid ?? null,
    };
  }
  for (const [pattern, reason] of CLOSED_PATTERNS) {
    if (pattern.test(text)) {
      return {
        ...accessClassForKey("closed"),
        reason,
        evidence: "text",
        qid: match?.qid ?? null,
      };
    }
  }
  if (match) {
    const evidence =
      match.evidence === "wikidata"
        ? "its Wikidata item is classed as a show cave (Q2232001)"
        : match.evidence === "name"
          ? "a Wikidata show cave of the same name is within 2 km"
          : "a Wikidata show cave is within 100 m";
    return {
      ...accessClassForKey("open"),
      reason: `Open to the public: ${evidence}.`,
      evidence: match.evidence,
      qid: match.qid,
    };
  }
  /* "Tourist Cave: No" and "Guided tours: no" are not positive evidence. The
     phrase is removed rather than treated as a closure; other text can still
     establish access. */
  const openText = text.replace(
    /\b(?:show|tourist)\s?cave\s*[:=-]\s*no\b|\b(?:guided )?tours?\s*[:=-]\s*no\b/giu,
    " ",
  );
  for (const [pattern, reason] of OPEN_PATTERNS) {
    if (pattern.test(openText)) {
      return {
        ...accessClassForKey("open"),
        reason: `Open to the public: ${reason}`,
        evidence: "text",
        qid: null,
      };
    }
  }
  return {
    ...accessClassForKey("unknown"),
    reason: "The source carries no evidence that the cave is open to the public.",
    evidence: null,
    qid: null,
  };
}

/**
 * Apply the access match to the catalogue, add missing show caves and copy the
 * access classification onto every entrance row of a system.
 */
export function applyCaveAccess({ caves, systems, snapshot, bucketOf, allowAdditions = true }) {
  const result = matchShowCaves({ caves, snapshot, bucketOf });
  const groups = new Map();
  for (const cave of caves) {
    if (!groups.has(cave.systemKey)) groups.set(cave.systemKey, []);
    groups.get(cave.systemKey).push(cave);
  }

  const additions = allowAdditions ? result.additions : [];
  for (const addition of additions) {
    caves.push(addition.cave);
    systems.push(addition.system);
    groups.set(addition.cave.systemKey, [addition.cave]);
    result.matches.set(addition.cave.systemKey, {
      qid: addition.cave.showCaveQid,
      name: addition.cave.name,
      evidence: "wikidata",
    });
  }

  const stats = {
    openSystems: 0,
    unknownSystems: 0,
    closedSystems: 0,
    openEntrances: 0,
    unknownEntrances: 0,
    closedEntrances: 0,
    renamedSystems: 0,
    additions: additions.length,
    excludedNonCave: result.excludedNonCave,
    unresolved: result.unresolved.length,
    linkedSystems: result.linkedSystems,
  };

  for (const system of systems) {
    const records = groups.get(system.key);
    if (!records?.length) continue;
    const match = result.matches.get(system.key) ?? null;

    /* A matched show-cave label can repair an unnamed or generic OSM record;
       it is the same cave, and the label is the source's name for it. */
    if (match && (!system.name || isGenericCaveName(system.name))) {
      system.name = match.name;
      for (const record of records) record.systemName = match.name;
      stats.renamedSystems += 1;
    }

    const access = classifyCaveAccess({ records, match });
    system.accessCode = access.code;
    system.accessKey = access.key;
    system.accessLabel = access.label;
    system.accessReason = access.reason;
    system.accessEvidence = access.evidence;
    system.accessQid = access.qid;
    system.showCaveQid = match?.qid ?? null;

    for (const record of records) {
      record.accessCode = access.code;
      record.accessKey = access.key;
      record.accessLabel = access.label;
      record.accessReason = access.reason;
      record.accessEvidence = access.evidence;
      record.accessQid = access.qid;
      record.showCaveQid = match?.qid ?? null;
    }

    if (access.code === 0) {
      stats.openSystems += 1;
      stats.openEntrances += records.length;
    } else if (access.code === 2) {
      stats.closedSystems += 1;
      stats.closedEntrances += records.length;
    } else {
      stats.unknownSystems += 1;
      stats.unknownEntrances += records.length;
    }
  }

  return { ...result, additions, stats };
}
