/**
 * Offline audit for the climbing catalogue.
 *
 * The source is OpenBeta's climbing index, not a general map dump. A row with
 * a stable key, a name and a place in the hierarchy is a climbing-area record,
 * but it is not automatically publishable under the admission rule. The audit
 * applies both the evidence labels and the admission check:
 *
 *   verified (2)    an independent Wikipedia/Wikidata identity in
 *                   data/climbing-verification.json;
 *   recorded (1)    OpenBeta records a climb under the area or a descendant,
 *                   or the area contains a recorded or verified child;
 *   source-only (3) a directory-linked OpenBeta climbing area (a numeric
 *                   Mountain Project id) with no recorded climb total and no
 *                   independent identity. It stays listed with the gap stated,
 *                   never called verified;
 *   blocked (0)     a row that is not admitted: a known closure, private-land
 *                   prohibition or explicit no-access rule; a facility, lodging,
 *                   rental, parking or tour product; an unusable place with no
 *                   name, no stable key or no location and no activity; a
 *                   source-only row with only a synthetic OpenBeta UUID and no
 *                   directory identity; or a row with no exact source page. A
 *                   numeric Mountain Project id builds an area URL and an
 *                   independently verified row carries its exact Wikipedia
 *                   article; an unverified OpenBeta UUID has only a dataset
 *                   id, which is not a link a reader can open.
 *
 * Blocked rows remain in the shards with code 0. They are not deleted, so the
 * source and the reason stay auditable. This is a source-level admission audit,
 * not a field check or a legal-access determination.
 *
 * The audit never fetches. The verification snapshot is refreshed separately,
 * and the OpenBeta sync re-fetches the source facts.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  ADMISSION_RULE_TEXT,
  ADMISSION_VERSION,
  classifyClimbingAdmission,
} from "./climbing-admission.mjs";
import { isMappedCoordinate } from "./climbing-verification.mjs";

export const BUCKET_COUNT = 32;
const DIRECTORY_KEY_RE = /^\d+$/;
const SYNTHETIC_KEY_RE = /^ob[0-9a-f]{12}$/;
const DATA_DIR = "data/climbing-spots";
const META_FILE = "src/data/climbingSpotsMeta.ts";
const REPORT_FILE = "data/climbing-audit-report.json";
const KEY_RE = /^(?:\d+|ob[0-9a-f]{12})$/;
/* A source page a reader can open: a guidebook or area page (tier 1) or an
   OpenStreetMap element page (tier 2, ODbL). Nothing else is a citation. */
const SOURCE_URL_RE =
  /^https:\/\/(?:openbeta\.io\/area\/[0-9a-f-]{36}|www\.mountainproject\.com\/area\/\d+|(?:www\.)?openstreetmap\.org\/(?:node|way|relation)\/\d+)$/i;

export const AUDIT_CODE = {
  verified: 2,
  recorded: 1,
  sourceOnly: 3,
  suppressed: 0,
};

export const AUDIT_CLASS_LABELS = {
  2: "Verified",
  1: "Recorded climbs",
  3: "Source only",
  0: "Blocked",
};

export function bucketOf(key) {
  if (/^\d+$/.test(key)) return Number(key) % BUCKET_COUNT;
  return Number.parseInt(key.slice(2, 10), 16) % BUCKET_COUNT;
}

function keyOrder(left, right) {
  const leftNumeric = /^\d+$/.test(left);
  const rightNumeric = /^\d+$/.test(right);
  if (leftNumeric && rightNumeric) return Number(left) - Number(right);
  if (leftNumeric) return -1;
  if (rightNumeric) return 1;
  return left.localeCompare(right);
}

/**
 * One identity for a climbing row: its normalized name at one five-decimal
 * point. Parent and kind are deliberately excluded: OpenBeta records the same
 * named place both as a container and as its own child, or under two parents.
 */
export function climbingDuplicateKey(row) {
  const name =
    typeof row?.[0] === "string"
      ? row[0]
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/['’]/g, "")
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim()
      : "";
  const lat = row?.[4];
  const lon = row?.[5];
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat === 0 && lon === 0) return null;
  return `${name}|${lat.toFixed(5)},${lon.toFixed(5)}`;
}

function coordinateClass(lat, lon) {
  if (
    lat === null ||
    lon === null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    (lat === 0 && lon === 0)
  ) {
    return "missing";
  }
  return Number.isInteger(lat) && Number.isInteger(lon) ? "coarse" : "mapped";
}

function countryOf(row) {
  return row[2] || "Unknown";
}

const PLACEHOLDER_NAME =
  /^(?:unknown|unnamed|no name|n\/a|na|tbd|test|placeholder|closed|construction)$/i;

function baseSuppressionReason(row, activity) {
  const name = typeof row[0] === "string" ? row[0].trim() : "";
  if (!name) return "no_name";
  if (PLACEHOLDER_NAME.test(name)) return "placeholder_name";
  if (!KEY_RE.test(row[1])) return "no_key";
  const childBuckets = Array.isArray(row[8]) ? row[8] : [];
  if (
    coordinateClass(row[4], row[5]) === "missing" &&
    childBuckets.length === 0 &&
    !activity.hasActivity(row[1])
  ) {
    return "no_location_or_children";
  }
  return null;
}

function blockReason(
  row,
  activity,
  admission,
  parentKeysWithChildren,
  verifiedKeys,
  sourcePageByKey,
) {
  const base = baseSuppressionReason(row, activity);
  if (base) return { reason: base, detail: null };
  const admitted = admission.blocked.get(row[1]);
  if (admitted) return admitted;
  /* A synthetic OpenBeta UUID is a source row, not a directory identity. If it
     has no recorded climb and no active child, there is no evidence that this
     is a climbing place people can visit, so it is quarantined. Numeric keys
     keep their Mountain Project directory evidence and remain source-only. */
  if (
    SYNTHETIC_KEY_RE.test(row[1]) &&
    !DIRECTORY_KEY_RE.test(row[1]) &&
    !activity.hasActivity(row[1]) &&
    !activity.hasRecorded(row[1]) &&
    !parentKeysWithChildren.has(row[1])
  ) {
    return { reason: "no_activity_evidence", detail: null };
  }
  /* Every shipped place needs a page a reader can open. Numeric keys build the
     exact Mountain Project area URL and verified rows carry their exact
     Wikipedia article; an unverified OpenBeta UUID has no per-record page. */
  if (
    SYNTHETIC_KEY_RE.test(row[1]) &&
    !verifiedKeys.has(row[1]) &&
    !sourcePageByKey.has(row[1])
  ) {
    return { reason: "no_source_url", detail: null };
  }
  return null;
}

const NON_BLOCKING_CHECKS = new Set([
  "activityUnresolvedPublished",
  "facilityContainersRetained",
  "facilityContainersWithoutActivity",
  "facilityContainersBlocked",
  "reparentedChildren",
  "unresolvedFacilityNames",
  "accessWordingReview",
  "verifiedBlocked",
]);

/**
 * Apply the labels and admission rule to source rows (the first ten fields are
 * read; an older audit's code and article fields are ignored and recomputed).
 */
export function auditClimbingRows(rows, verification, { today } = {}) {
  const generatedAt = today ?? new Date().toISOString().slice(0, 10);
  const records = verification?.records ?? {};
  const verificationKeys = Object.keys(records);
  const sourceRows = rows.map((row) => row.slice(0, 10));
  /* Fields 15-16 carry the Mountain Project directory attachment. They are
     not audit inputs, but a re-audit must not drop them. */
  const extrasByKey = new Map(
    rows
      .filter((row) => row.length > 15)
      .map((row) => [
        row[1],
        [row[15] ?? null, row[16] ?? null, row[17] ?? null],
      ]),
  );
  /* The OpenBeta area page the sync attached to a synthetic-key row. Older
     shards have no such field; the audit then keeps the row only if it is
     independently verified or has a numeric Mountain Project id. */
  const sourcePageByKey = new Map(
    rows
      .filter((row) => typeof row[13] === "string" && SOURCE_URL_RE.test(row[13]))
      .map((row) => [row[1], row[13]]),
  );
  /* Tier 1 is a guidebook or area page; tier 2 is an OSM element page. The
     tier is recorded on the row so the app can mark the weaker citation. */
  const tierByKey = new Map(
    rows
      .filter((row) => sourcePageByKey.has(row[1]))
      .map((row) => [row[1], row[14] === 3 ? 3 : row[14] === 2 ? 2 : 1]),
  );
  const blockInfo = (row) =>
    blockReason(
      row,
      activity,
      admission,
      parentKeysWithChildren,
      verifiedKeys,
      sourcePageByKey,
    );
  const rowKeys = new Set(sourceRows.map((row) => row[1]));
  /* Use the source parent links, not the rebuilt child-bucket lists, so a
     second audit over its own shards reaches the same verdict. */
  const parentKeysWithChildren = new Set(
    sourceRows.map((row) => row[7]).filter(Boolean),
  );
  const verifiedKeys = new Set(
    verificationKeys.filter((key) => rowKeys.has(key)),
  );
  const admission = classifyClimbingAdmission(sourceRows, verifiedKeys);
  const activity = admission.activity;
  const publishedReparentedChildren = [...
    admission.reparentedParentByKey.keys()
  ].filter((key) => !admission.blocked.has(key)).length;
  /* Facility containers with no activity are blocked; their source-only child
     crags move to the container's parent instead of being orphaned or deleted. */
  const outputSourceRows = sourceRows.map((row) => {
    if (!admission.reparentedParentByKey.has(row[1])) return row;
    const next = row.slice();
    next[7] = admission.reparentedParentByKey.get(row[1]);
    return next;
  });
  const outputByKey = new Map(outputSourceRows.map((row) => [row[1], row]));
  /* Rows quarantined for having no exact source page stay in the source but
     cannot be a child's published parent. Walk those children up to the
     nearest citable ancestor so a published page never links to a hidden row. */
  const noSourceKeys = new Set(
    outputSourceRows
      .filter(
        (row) =>
          SYNTHETIC_KEY_RE.test(row[1]) &&
          !verifiedKeys.has(row[1]) &&
          !sourcePageByKey.has(row[1]),
      )
      .map((row) => row[1]),
  );
  const nearestPublishedParent = (parentKey, seen = new Set()) => {
    let current = parentKey;
    while (current && noSourceKeys.has(current)) {
      if (seen.has(current)) return null;
      seen.add(current);
      current = outputByKey.get(current)?.[7] ?? null;
    }
    return current;
  };
  let reparentedFromNoSource = 0;
  for (const row of outputSourceRows) {
    if (!row[7] || !noSourceKeys.has(row[7])) continue;
    row[7] = nearestPublishedParent(row[7]);
    reparentedFromNoSource += 1;
  }
  for (const [childKey, parentKey] of admission.reparentedParentByKey) {
    if (admission.blocked.has(childKey) || !parentKey) continue;
    const parent = outputByKey.get(parentKey);
    if (!parent) continue;
    const bucket = bucketOf(childKey);
    if (!Array.isArray(parent[8])) parent[8] = [];
    if (!parent[8].includes(bucket)) {
      parent[8].push(bucket);
      parent[8].sort((left, right) => left - right);
    }
  }

  /* One identity, one published climbing place. OpenBeta sometimes records the
     same named point twice under different parents, or as both a container and
     its own child. Keep the strongest record and reparent the children of any
     suppressed duplicate so no published row points at a blocked parent. */
  const duplicateGroups = new Map();
  for (const row of outputSourceRows) {
    if (blockInfo(row)) continue;
    const duplicateKey = climbingDuplicateKey(row);
    if (!duplicateKey) continue;
    const list = duplicateGroups.get(duplicateKey) ?? [];
    list.push(row);
    duplicateGroups.set(duplicateKey, list);
  }
  const hasChildByKey = new Set(
    outputSourceRows.map((row) => row[7]).filter(Boolean),
  );
  const evidenceRank = (row) =>
    (verifiedKeys.has(row[1]) ? 8 : 0) +
    (activity.hasRecorded(row[1]) ? 4 : 0) +
    (activity.hasActivity(row[1]) ? 2 : 0) +
    (hasChildByKey.has(row[1]) ? 1 : 0);
  const duplicateSuppressedByKey = new Map();
  const duplicateParentRemap = new Map();
  for (const list of duplicateGroups.values()) {
    if (list.length < 2) continue;
    const ranked = [...list].sort(
      (left, right) =>
        evidenceRank(right) - evidenceRank(left) ||
        keyOrder(left[1], right[1]),
    );
    const [survivor, ...losers] = ranked;
    for (const loser of losers) {
      duplicateSuppressedByKey.set(loser[1], survivor[1]);
      for (const child of outputSourceRows) {
        if (child[7] !== loser[1]) continue;
        if (child[1] === survivor[1]) {
          /* The survivor was a child of the row being suppressed: it takes the
             loser's place in the hierarchy instead of becoming its own parent. */
          duplicateParentRemap.set(survivor[1], loser[7] ?? null);
        } else {
          duplicateParentRemap.set(child[1], survivor[1]);
        }
      }
    }
  }
  const resolveDuplicateParent = (parentKey, seen = new Set()) => {
    if (!parentKey || !duplicateParentRemap.has(parentKey)) return parentKey;
    if (seen.has(parentKey)) return null;
    seen.add(parentKey);
    return resolveDuplicateParent(duplicateParentRemap.get(parentKey), seen);
  };
  for (const row of outputSourceRows) {
    if (!duplicateParentRemap.has(row[1])) continue;
    row[7] = resolveDuplicateParent(duplicateParentRemap.get(row[1]));
  }

  const auditedRows = outputSourceRows.map((row) => {
    const key = row[1];
    const verified = verifiedKeys.has(key);
    const active = activity.hasActivity(key);
    const recorded = activity.hasRecorded(key);
    const blocked = blockInfo(row);
    let code;
    if (duplicateSuppressedByKey.has(key)) code = AUDIT_CODE.suppressed;
    else if (blocked) code = AUDIT_CODE.suppressed;
    else if (verified) code = AUDIT_CODE.verified;
    else if (active || recorded) code = AUDIT_CODE.recorded;
    else code = AUDIT_CODE.sourceOnly;
    return [
      ...row,
      code,
      code === AUDIT_CODE.verified ? records[key]?.article ?? null : null,
      recorded ? 1 : 0,
      sourcePageByKey.get(key) ?? null,
      tierByKey.get(key) ?? null,
      ...(extrasByKey.get(key) ?? [null, null, null]),
    ];
  });

  const byKey = new Map(auditedRows.map((row) => [row[1], row]));
  /* Rebuild every published parent's child-bucket list from the rows that are
     actually published under it. This repairs stale buckets after a facility
     container is removed and keeps the lazy child-shard loads correct. */
  const childBucketsByParent = new Map();
  for (const row of auditedRows) {
    if (row[10] === 0 || !row[7]) continue;
    const parent = byKey.get(row[7]);
    if (!parent || parent[10] === 0) continue;
    const buckets = childBucketsByParent.get(row[7]) ?? new Set();
    buckets.add(bucketOf(row[1]));
    childBucketsByParent.set(row[7], buckets);
  }
  for (const row of auditedRows) {
    if (row[10] === 0) continue;
    row[8] = [...(childBucketsByParent.get(row[1]) ?? [])].sort(
      (left, right) => left - right,
    );
  }
  const published = auditedRows.filter((row) => row[10] !== 0);
  const verifiedRows = auditedRows.filter((row) => row[10] === 2);
  const sourceOnlyRows = auditedRows.filter((row) => row[10] === 3);
  const recordedRows = published.filter((row) => activity.hasRecorded(row[1]));
  const activeWithoutRecorded = published.filter(
    (row) => activity.hasActivity(row[1]) && !activity.hasRecorded(row[1]),
  );
  const coordinates = { mapped: 0, coarse: 0, missing: 0 };
  for (const row of published) {
    coordinates[coordinateClass(row[4], row[5])] += 1;
  }

  const publishedWithUnknownParent = published.filter((row) => {
    const parentKey = row[7];
    if (!parentKey) return false;
    const parent = byKey.get(parentKey);
    return !parent || parent[10] === 0;
  });
  const publishedWithoutName = published.filter(
    (row) => !row[0] || !row[0].trim(),
  );
  const publishedWithoutKey = published.filter((row) => !KEY_RE.test(row[1]));
  const verifiedNotPublished = published.filter(
    (row) => verifiedKeys.has(row[1]) && row[10] !== 2,
  );
  const verifiedBlocked = sourceRows.filter(
    (row) => verifiedKeys.has(row[1]) && admission.blocked.has(row[1]),
  );
  const unknownVerificationKeys = verificationKeys.filter(
    (key) => !rowKeys.has(key),
  );
  const duplicateKeys = sourceRows.length - rowKeys.size;
  const duplicatePublishedGroups = new Map();
  for (const row of published) {
    const duplicateKey = climbingDuplicateKey(row);
    if (!duplicateKey) continue;
    duplicatePublishedGroups.set(
      duplicateKey,
      (duplicatePublishedGroups.get(duplicateKey) ?? 0) + 1,
    );
  }
  const duplicateIdentitiesPublished = [...
    duplicatePublishedGroups.values()
  ].filter((count) => count > 1).length;
  const missingArticles = verifiedRows.filter((row) => !row[11]);
  const unmappedVerified = verifiedRows.filter(
    (row) => !isMappedCoordinate(row[4], row[5]),
  );
  const suppressedWithActivity = auditedRows.filter((row) => {
    const reason = baseSuppressionReason(row, activity);
    return (
      row[10] === 0 &&
      reason !== null &&
      reason !== "placeholder_name" &&
      activity.hasActivity(row[1])
    );
  });
  const facilityOrTourPublished = published.filter((row) =>
    admission.facilityBlocked.has(row[1]),
  );
  const knownClosurePublished = published.filter((row) =>
    admission.closureBlocked.has(row[1]),
  );

  const suppressed = auditedRows.filter((row) => row[10] === 0);
  const suppressionReasonByKey = new Map(
    [...duplicateSuppressedByKey.keys()].map((key) => [key, "duplicate_identity"]),
  );
  const suppressionReasons = {};
  for (const row of suppressed) {
    const reason =
      suppressionReasonByKey.get(row[1]) ??
      blockInfo(row)?.reason ?? "other";
    suppressionReasons[reason] = (suppressionReasons[reason] ?? 0) + 1;
  }
  /* Key order must not depend on which entry point ran the audit: the sync and
     the new-source script iterate their own maps. Sort so both write the same
     report bytes. */
  for (const reason of Object.keys(suppressionReasons)
    .sort((left, right) => left.localeCompare(right))
    .slice()) {
    const total = suppressionReasons[reason];
    delete suppressionReasons[reason];
    suppressionReasons[reason] = total;
  }
  const byCountry = {};
  for (const row of published) {
    const country = countryOf(row);
    byCountry[country] = (byCountry[country] ?? 0) + 1;
  }
  const suppressedByCountry = {};
  for (const row of suppressed) {
    const country = countryOf(row);
    suppressedByCountry[country] = (suppressedByCountry[country] ?? 0) + 1;
  }

  const publishedSourceOnlyKeys = new Set(
    sourceOnlyRows.map((row) => row[1]),
  );
  const activityUnresolvedByReason = {};
  for (const entry of admission.activityUnresolved) {
    if (!publishedSourceOnlyKeys.has(entry.key)) continue;
    activityUnresolvedByReason[entry.reason] =
      (activityUnresolvedByReason[entry.reason] ?? 0) + 1;
  }
  const evidenceBlocked = suppressed.filter(
    (row) =>
      blockInfo(row)?.reason === "no_activity_evidence",
  );

  const counts = {
    total: auditedRows.length,
    published: published.length,
    duplicateSuppressed: duplicateSuppressedByKey.size,
    verified: verifiedRows.length,
    verificationIdentities: verifiedKeys.size,
    verifiedDuplicateSuppressed: verifiedKeys.size - verifiedRows.length,
    recorded: recordedRows.length,
    activityContainers: activeWithoutRecorded.length,
    sourceOnly: sourceOnlyRows.length,
    suppressed: suppressed.length,
    evidenceBlocked: evidenceBlocked.length,
    admissionBlocked: admission.blocked.size,
    facilityBlocked: admission.facilityBlocked.size,
    facilityContainersBlocked: admission.blockedFacilityContainers.length,
    reparentedChildren: publishedReparentedChildren,
    reparentedFromNoSource,
    noSourceUrl: suppressionReasons.no_source_url ?? 0,
    closureBlocked: admission.closureBlocked.size,
    activityUnresolved: sourceOnlyRows.length,
    facilityContainersRetained: admission.facilityContainers.length,
    facilityContainersWithoutActivity:
      admission.facilityContainersWithoutActivity.length,
    unresolvedFacilityNames: admission.unresolvedFacilityNames.length,
    accessWordingReview: admission.accessReview.length,
    roots: published.filter((row) => row[7] === null).length,
    mountainProjectLinked: published.filter((row) => /^\d+$/.test(row[1]))
      .length,
    openBetaLinked: published.filter(
      (row) => typeof row[13] === "string" && row[13].startsWith("https://openbeta.io/area/"),
    ).length,
    osmELEMENTLinked: published.filter(
      (row) => typeof row[13] === "string" && /openstreetmap\.org\//.test(row[13]),
    ).length,
    tier1: published.filter((row) => row[14] === 1).length,
    tier2: published.filter((row) => row[14] === 2).length,
    tier3: published.filter((row) => row[14] === 3).length,
    withDisciplines: published.filter((row) => row[9].length > 0).length,
    withRegion: published.filter((row) => row[3].trim()).length,
    mappedCoordinates: coordinates.mapped,
    coarseCoordinates: coordinates.coarse,
    missingCoordinates: coordinates.missing,
    countries: Object.keys(byCountry).length,
  };

  const checkCounts = {
    publishedWithoutName: publishedWithoutName.length,
    publishedWithoutKey: publishedWithoutKey.length,
    publishedWithUnknownParent: publishedWithUnknownParent.length,
    verifiedNotPublished: verifiedNotPublished.length,
    unknownVerificationKeys: unknownVerificationKeys.length,
    duplicateKeys,
    duplicateIdentitiesPublished,
    missingArticles: missingArticles.length,
    unmappedVerified: unmappedVerified.length,
    suppressedWithActivity: suppressedWithActivity.length,
    facilityOrTourPublished: facilityOrTourPublished.length,
    knownClosureOrNoAccessPublished: knownClosurePublished.length,
    activityUnresolvedPublished: sourceOnlyRows.length,
    facilityContainersRetained: admission.facilityContainers.length,
    facilityContainersWithoutActivity:
      admission.facilityContainersWithoutActivity.length,
    facilityContainersBlocked: admission.blockedFacilityContainers.length,
    reparentedChildren: publishedReparentedChildren,
    publishedWithoutSourceUrl: published.filter(
      (row) => !DIRECTORY_KEY_RE.test(row[1]) && !row[11] && !row[13],
    ).length,
    unresolvedFacilityNames: admission.unresolvedFacilityNames.length,
    accessWordingReview: admission.accessReview.length,
    verifiedBlocked: verifiedBlocked.length,
  };
  const failed = Object.entries(checkCounts).filter(
    ([check, value]) => value > 0 && !NON_BLOCKING_CHECKS.has(check),
  );

  const meta = `/**
 * Generated by scripts/audit-climbing-spots.mjs and
 * scripts/sync-climbing-spots.mjs. Do not edit by hand.
 *
 * OpenBeta publishes its climbing data under CC0 1.0. Each record keeps the
 * place name, hierarchy, coordinates, source key and discipline totals.
 *
 * ${counts.published.toLocaleString("en-US")} of ${counts.total.toLocaleString("en-US")} source records are published.
 * ${counts.verified.toLocaleString("en-US")} are independently verified (${counts.verificationIdentities.toLocaleString("en-US")} verification identities;
 * ${counts.verifiedDuplicateSuppressed.toLocaleString("en-US")} suppressed as duplicate copies) by an exact English Wikipedia article,
 * a Wikidata point within 2 km and a climbing-area or climbable-landform
 * category. ${counts.recorded.toLocaleString("en-US")} carry recorded-climb evidence; ${counts.sourceOnly.toLocaleString("en-US")} are
 * source-only and say so. ${counts.openBetaLinked.toLocaleString("en-US")} rows cite their exact OpenBeta area page. ${counts.suppressed.toLocaleString("en-US")} are blocked by the admission audit
 * (known closure/private/no-access, facility/tour product, unusable, a
 * synthetic source row with no directory identity, or no exact source page)
 * or suppressed as duplicate identities; ${counts.duplicateSuppressed.toLocaleString("en-US")} of those are the
 * same named point recorded twice in the source. Blocked rows remain in the
 * shards with audit code 0.
 */
export const CLIMBING_SPOTS_META = {
  generatedAt: ${JSON.stringify(generatedAt)},
  count: ${counts.published},
  sourceCount: ${counts.total},
  verified: ${counts.verified},
  verificationIdentities: ${counts.verificationIdentities},
  verifiedDuplicateSuppressed: ${counts.verifiedDuplicateSuppressed},
  recorded: ${counts.recorded},
  activityContainers: ${counts.activityContainers},
  sourceOnly: ${counts.sourceOnly},
  suppressed: ${counts.suppressed},
  duplicateSuppressed: ${counts.duplicateSuppressed},
  evidenceBlocked: ${counts.evidenceBlocked},
  admissionBlocked: ${counts.admissionBlocked},
  facilityBlocked: ${counts.facilityBlocked},
  closureBlocked: ${counts.closureBlocked},
  activityUnresolved: ${counts.activityUnresolved},
  roots: ${counts.roots},
  mountainProjectLinked: ${counts.mountainProjectLinked},
  openBetaLinked: ${counts.openBetaLinked},
  osmElementLinked: ${counts.osmELEMENTLinked},
  tier1: ${counts.tier1},
  tier2: ${counts.tier2},
  withDisciplines: ${counts.withDisciplines},
  withRegion: ${counts.withRegion},
  /* A whole-degree source point is a regional default, not a surveyed crag;
     0,0 is treated as missing. The records stay in the catalogue, but neither
     class is used for distance or globe placement. */
  mappedCoordinates: ${counts.mappedCoordinates},
  coarseCoordinates: ${counts.coarseCoordinates},
  missingCoordinates: ${counts.missingCoordinates},
  countries: ${counts.countries},
  bucketCount: ${BUCKET_COUNT},
  source: "OpenBeta",
  sourceUrl: "https://openbeta.io",
  license: "CC0 1.0",
  verifiedSource: "English Wikipedia and Wikidata",
  verifiedSourceUrl: "https://en.wikipedia.org/",
  verifiedLicense: "Wikipedia CC BY-SA 4.0; Wikidata CC0 1.0",
  verifiedAt: ${JSON.stringify(verification?.generatedAt ?? null)},
  verificationMethod:
    "Exact English Wikipedia title, Wikidata point within 2 km, non-settlement item, and a climbing-area or climbable-landform category. Verification is identity evidence, not a recorded-climb or access claim.",
  admissionMethod:
    ${JSON.stringify(ADMISSION_RULE_TEXT)},
} as const;
`;

  /* Sample order follows the input row order, which differs between the sync
     (shard order) and the new-source script (key order). Sort by key so both
     entry points write the same report. */
  for (const list of [
    admission.accessReview,
    admission.unresolvedFacilityNames,
    admission.facilityLeaves,
    admission.blockedFacilityContainers,
    admission.facilityContainersWithoutActivity,
    admission.activityUnresolved,
  ]) {
    if (!Array.isArray(list)) continue;
    if (!list.every((entry) => typeof entry?.key === "string")) continue;
    list.sort((left, right) => keyOrder(left.key, right.key));
  }

  const admissionSamples = {
    blockedByReason: suppressionReasons,
    facilityLeaves: admission.facilityLeaves,
    blockedFacilityContainers: admission.blockedFacilityContainers,
    facilityContainersWithoutActivity:
      admission.facilityContainersWithoutActivity,
    unresolvedFacilityNames: admission.unresolvedFacilityNames,
    accessWordingReview: admission.accessReview,
    activityUnresolved: {
      count: admission.activityUnresolved.length,
      byReason: activityUnresolvedByReason,
      samples: admission.activityUnresolved.slice(0, 20),
      note: "These rows remain published as source-only with their activity gap stated. They are not counted as activity-verified.",
    },
  };

  const report = {
    generatedAt,
    source: "OpenBeta + English Wikipedia/Wikidata + admission audit",
    method:
      "Every source row is classified. Published rows must be a real climbing place with a public source page (an exact Mountain Project area id or an exact Wikipedia article); known closure/private/no-access and facility/tour-product rows are blocked; numeric source-only rows stay published with the activity gap stated; unverified OpenBeta UUID rows with no per-record page are quarantined rather than shown without a citation. Verified requires an exact article title, a Wikidata point within 2 km, a non-settlement item and a climbing-area or climbable-landform category. Recorded means OpenBeta aggregates at least one climb under the area or a descendant.",
    admission: {
      version: ADMISSION_VERSION,
      rules: ADMISSION_RULE_TEXT,
      checked: counts.total,
      published: counts.published,
      blocked: counts.suppressed,
      blockedByReason: suppressionReasons,
      facilityOrTourBlocked: counts.facilityBlocked,
      knownClosureOrNoAccessBlocked: counts.closureBlocked,
      facilityOrTourPublished: checkCounts.facilityOrTourPublished,
            knownClosureOrNoAccessPublished: checkCounts.knownClosureOrNoAccessPublished,
      evidenceBlocked: counts.evidenceBlocked,
      facilityContainersRetained: counts.facilityContainersRetained,
      facilityContainersWithoutActivity:
        counts.facilityContainersWithoutActivity,
      facilityContainersBlocked: counts.facilityContainersBlocked,
      reparentedChildren: counts.reparentedChildren,
      unresolvedFacilityNames: counts.unresolvedFacilityNames,
      accessWordingReview: counts.accessWordingReview,
      activityUnresolved: counts.activityUnresolved,
      activityUnresolvedByReason,
      evidenceBlocked: counts.evidenceBlocked,
      samples: admissionSamples,
      limits: [
        "The bulk OpenBeta layer is identity evidence, not a legal-access audit. A known closure or private-land rule is disqualifying when the source name states it; unknown access is not permission.",
        "Blocked rows are retained in the shards with audit code 0, not deleted, so the source and reason stay auditable.",
        "A source-only row with only a synthetic OpenBeta UUID has no directory identity or recorded activity and is blocked. A numeric Mountain Project key is retained as source-only directory evidence.",
        "Facility-like names with recorded or verified activity are treated as climbing areas named after a facility, not as the facility. Ambiguous names with no activity are reported and stay source-only rather than being silently admitted or deleted.",
      ],
    },
    counts,
    checks: {
      passed: failed.length === 0,
      counts: checkCounts,
      notes: [
        "Every published row has a stable key and a non-empty name.",
        "A published row never points at a blocked parent.",
        "Every verification key resolves to a source row; no verification record floats.",
        "A verified row has a mapped point and an English Wikipedia article title.",
        "No source row key is duplicated.",
        "No row with recorded or verified activity was suppressed for unusability.",
        "No facility/tour-product or known closure/private/no-access row is published.",
        "Activity-unresolved rows are reported separately and stay published source-only; they are not treated as verified activity.",
      ],
    },
    publishedClasses: {
      verified: counts.verified,
      recorded: counts.recorded,
      activityContainers: counts.activityContainers,
      sourceOnly: counts.sourceOnly,
      activityUnresolved: counts.activityUnresolved,
      blocked: counts.suppressed,
      evidenceBlocked: counts.evidenceBlocked,
      note:
        "Recorded climbs are OpenBeta's aggregate, not a route count for the row itself. Source-only records with a numeric Mountain Project directory id stay listed with the gap stated. Blocked records, including synthetic-UUID rows with no activity evidence or no per-record page, stay in the shards with code 0 and have no public page.",
    },
    suppressed: {
      reasons: suppressionReasons,
      /* Exact key to reason, so a subset (for example one discipline) can be
         accounted for without guessing from the samples. */
      byKey: Object.fromEntries(
        [...suppressionReasonByKey.entries()]
          .concat(
            suppressed
              .filter((row) => !suppressionReasonByKey.has(row[1]))
              .map((row) => [row[1], blockInfo(row)?.reason ?? "other"]),
          )
          .sort((left, right) => keyOrder(left[0], right[0])),
      ),
      byCountry: Object.fromEntries(
        Object.entries(suppressedByCountry).sort(
          (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
        ),
      ),
      samples: suppressed.slice(0, 40).map((row) => ({
        key: row[1],
        name: row[0],
        country: countryOf(row),
        parentKey: row[7],
        reason:
          suppressionReasonByKey.get(row[1]) ?? blockInfo(row)?.reason ?? "other",
        detail: blockInfo(row)?.detail ?? null,
      })),
    },
    duplicates: {
      suppressed: counts.duplicateSuppressed,
      publishedGroups: duplicateIdentitiesPublished,
      samples: [...duplicateSuppressedByKey.entries()]
        .slice(0, 20)
        .map(([key, survivorKey]) => ({
          key,
          name: byKey.get(key)?.[0] ?? null,
          survivorKey,
          survivorName: byKey.get(survivorKey)?.[0] ?? null,
        })),
      note:
        "Same normalized name at the same point, regardless of parent or kind. The strongest record survives and children of a suppressed row are reparented; identity duplicates are never counted as published places.",
    },
    verified: {
      byReason: verification?.counts?.byReason ?? {},
      samples: verifiedRows.slice(0, 20).map((row) => ({
        key: row[1],
        name: row[0],
        country: countryOf(row),
        article: row[11],
      })),
      blocked: verifiedBlocked.map((row) => ({
        key: row[1],
        name: row[0],
        country: countryOf(row),
        reason: admission.blocked.get(row[1])?.reason ?? "other",
      })),
    },
    sourceOnly: {
      samples: sourceOnlyRows.slice(0, 20).map((row) => ({
        key: row[1],
        name: row[0],
        country: countryOf(row),
        parentKey: row[7],
      })),
      quarantinedWithoutDirectoryIdentity: evidenceBlocked
        .slice(0, 20)
        .map((row) => ({
          key: row[1],
          name: row[0],
          country: countryOf(row),
          reason: "no_activity_evidence",
        })),
    },
    limits: [
      "The audit is automated source triage, not a field check or a legal-access, route or safety claim.",
      "A recorded climb is OpenBeta's aggregate, not a route count for the record itself.",
      "OpenBeta's climb aggregates are uneven between countries; source-only rows with a numeric Mountain Project id stay listed rather than being deleted or called verified. Unverified OpenBeta UUID rows are quarantined because the source publishes no per-record page for them.",
      "Blocked rows remain in the shards with code 0; they are not deleted.",
      "Activity status is not established for every directory-linked source-only row. Those rows are reported as activity-unresolved and carry the source-only label; they are not silently treated as valid. Synthetic UUID rows without directory or activity evidence are quarantined.",
    ],
  };

  return {
    auditedRows,
    counts,
    checkCounts,
    meta,
    report,
    failedChecks: failed,
    admission,
  };
}

function serialiseRows(rows) {
  return (
    "[\n" +
    rows.map((row) => JSON.stringify(row)).join(",\n") +
    (rows.length ? "\n" : "") +
    "]\n"
  );
}

/** Write the audited shards, the generated meta module and the report. */
export async function writeClimbingOutputs({ auditedRows, meta, report }) {
  const buckets = Array.from({ length: BUCKET_COUNT }, () => []);
  for (const row of auditedRows) {
    buckets[bucketOf(row[1])].push(row);
  }

  await mkdir(DATA_DIR, { recursive: true });
  for (let index = 0; index < BUCKET_COUNT; index += 1) {
    const rows = buckets[index].sort((left, right) =>
      keyOrder(left[1], right[1]),
    );
    await writeFile(
      path.join(DATA_DIR, `${index}.json`),
      serialiseRows(rows),
      "utf8",
    );
  }

  await writeFile(META_FILE, meta, "utf8");
  await writeFile(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`, "utf8");
}
