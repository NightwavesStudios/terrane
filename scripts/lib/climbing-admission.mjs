/**
 * Deterministic admission audit for the published climbing catalogue.
 *
 * The admission rule is narrower than identity verification:
 *
 *   - a record must be a real climbing place or a hierarchy container with a
 *     published climbing child;
 *   - a known closure, private-land prohibition or explicit no-access rule is
 *     disqualifying, and its descendants inherit the block;
 *   - lodging, restaurants, rental desks, parking areas, trailheads, campgrounds,
 *     visitor centres and tour/guide products are not activities;
 *   - self-guided is the default. A record does not need a booking, guide,
 *     operator, fee or recorded climb total.
 *
 * The classifier deliberately distinguishes a facility name from a climbing
 * feature named after one: `Hotel Boulders` is a bouldering area, while
 * `Rental Crashpads, Bouldering Gear` is a shop. An ambiguous name is reported
 * as unresolved and keeps the source-only label instead of being silently
 * deleted or silently treated as valid.
 */
import { buildActivityIndex } from "./climbing-activity.mjs";

export const ADMISSION_VERSION = 2;

export const ADMISSION_RULE_TEXT =
  "A published climbing record is admitted only when it is a real climbing place with a numeric Mountain Project directory id, a recorded climb, or a hierarchy container with a published climbing child; it must have no known closure/private-land/no-access rule, must not be an obvious test/placeholder source row, and must not be a lodging, restaurant, rental desk, parking area, trailhead, campground, visitor centre or tour/guide product. A self-guided place does not need a booking, guide, operator, fee or recorded climb. Ambiguous synthetic source rows without directory or activity evidence are quarantined rather than silently admitted or deleted.";

const ACTIVITY_TERM_RE =
  /\b(boulder|boulders|boulderfield|bouldering|rock|rocks|wall|walls|cliff|cliffs|crag|crags|bluff|bluffs|slab|slabs|pinnacle|pinnacles|spire|spires|dome|domes|tor|tors|peak|peaks|mountain|mountains|buttress|arete|gully|chimney|corner|face|ledge|overhang|roof|fin|needle|tower|block|stone|outcrop|quarry|canyon|gorge|valley|ridge|escarpment|headland|mesa|butte|summit|formation|ice|glacier|cave|falls|routes?|problems?|traverse|dihedral|offwidth|crack|sector|cirque|trs?|climbs?|blocs?)\b/i;

const CLOSURE_RULES = [
  { label: "closed", re: /\bclosed\b/i },
  {
    label: "closure",
    re: /\([^)]*\bclosure\b[^)]*\)|\brespect (?:the )?closure\b/i,
  },
  { label: "no_public_access", re: /\bno (?:public )?access\b/i },
  { label: "no_climbing", re: /\bno climbing\b/i },
  { label: "private_property", re: /\bprivate (?:property|area|land|access)\b/i },
  { label: "private_bouldering", re: /\bprivate bouldering\b/i },
  { label: "permission", re: /\bpermission (?:needed|required)\b/i },
  { label: "do_not_use", re: /\bdo not (?:use|climb)\b/i },
];

/*
 * These phrases are a shop or a service before they are a place. They are
 * checked before the activity-term exemption so `Rental Crashpads, Bouldering
 * Gear` cannot pass merely because it contains the word "bouldering".
 */
const HARD_FACILITY_RULES = [
  {
    kind: "rental",
    re: /\brental\b.*\b(?:crashpads?|gear|equipment)\b|\b(?:crashpad|gear|equipment)\s+rental\b/i,
  },
  { kind: "outfitter", re: /\boutfitter\b/i },
  { kind: "guide_service", re: /\bguide service\b/i },
  { kind: "guided_tour", re: /\bguided tours?\b/i },
  { kind: "tour_company", re: /\btour company\b/i },
  { kind: "guide_link", re: /\bguide link\b/i },
];

const CONFIRMED_FACILITY_RULES = [
  { kind: "parking", re: /\bparking\b/i },
  { kind: "trailhead", re: /\btrailhead\b/i },
  { kind: "campground", re: /\bcampground\b/i },
  { kind: "camping", re: /\bcamping\b/i },
  { kind: "rv_park", re: /\brv park\b/i },
  { kind: "lodging", re: /\b(?:hostel|hotel|motel|lodge)\b/i },
  { kind: "resort", re: /\bresort\b/i },
  { kind: "picnic", re: /\bpicnic (?:area|site)\b/i },
  { kind: "restaurant", re: /\brestaurant\b/i },
  { kind: "visitor_center", re: /\bvisitor cent(?:er|re)\b/i },
  { kind: "ranger_station", re: /\branger station\b/i },
];

/*
 * A cafe, bar, club, shelter or tour name is often a climbing sector named
 * after the business, not the business itself. With no activity evidence these
 * are reported as unresolved; with recorded or verified activity they pass.
 */
const AMBIGUOUS_FACILITY_RULES = [
  { kind: "cafe", re: /\bcafe\b/i },
  { kind: "bar", re: /\bbar\b/i },
  { kind: "pub", re: /\bpub\b/i },
  { kind: "club", re: /\bclub\b/i },
  { kind: "shelter", re: /\bshelter\b/i },
  { kind: "tour", re: /\btours?\b/i },
  { kind: "guide", re: /\bguides?\b/i },
  { kind: "shop", re: /\b(?:shop|store)\b/i },
];

/* OpenBeta carries a few editorial test rows. These are not places a person can
   visit, so they must not reach a public catalogue under a plausible name. */
const PLACEHOLDER_NAME_RE = /\bplaceholder\b/i;
const SYNTHETIC_REGION_RE = /^\s*Test Area\b/i;

function isSyntheticSourceRow(row) {
  return PLACEHOLDER_NAME_RE.test(row[0] ?? "") || SYNTHETIC_REGION_RE.test(row[3] ?? "");
}

const ACCESS_REVIEW_RULES = [
  { label: "trespass", re: /\btrespass(?:ing)?\b/i },
  { label: "illegal", re: /\billegal\b/i },
  { label: "road_closure", re: /\broad closure\b/i },
  { label: "no_camping", re: /\bno camping\b/i },
  { label: "private_name", re: /\bprivate\b/i },
];

function normalizeName(value) {
  return typeof value === "string"
    ? value
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[‘’]/g, "'")
        .replace(/\s+/g, " ")
        .trim()
    : "";
}

/** Classify a source name without looking at its activity evidence. */
export function classifyAdmissionName(value) {
  const name = normalizeName(value);
  if (!name) return null;

  for (const rule of CLOSURE_RULES) {
    if (rule.re.test(name)) {
      return { kind: "closure", detail: rule.label };
    }
  }

  for (const rule of HARD_FACILITY_RULES) {
    if (rule.re.test(name)) {
      return { kind: "facility", facilityKind: rule.kind, hard: true };
    }
  }

  // "No Camping Here" is a climbing-area name, not a campground. It is
  // reported through the access-wording review instead of being blocked.
  if (/\bno camping\b/i.test(name)) return null;

  /*
   * A climbing feature named after a facility, such as `Campground Wall` or
   * `Hotel Boulders`, is not the facility. Leave it for activity evidence.
   */
  if (ACTIVITY_TERM_RE.test(name)) return null;

  for (const rule of CONFIRMED_FACILITY_RULES) {
    if (rule.re.test(name)) {
      return { kind: "facility", facilityKind: rule.kind, hard: false };
    }
  }

  for (const rule of AMBIGUOUS_FACILITY_RULES) {
    if (rule.re.test(name)) {
      return { kind: "ambiguous", facilityKind: rule.kind };
    }
  }

  return null;
}

function accessReviewLabels(value) {
  const name = normalizeName(value);
  return ACCESS_REVIEW_RULES.filter((rule) => rule.re.test(name)).map(
    (rule) => rule.label,
  );
}

/**
 * Classify admission for a source snapshot.
 *
 * `verifiedKeys` is the independent identity set. Activity is rebuilt after
 * closure blocks are applied so a parent cannot look active only because its
 * only child is a closed area.
 */
export function classifyClimbingAdmission(rows, verifiedKeys = []) {
  const sourceRows = rows.map((row) => row.slice(0, 10));
  const byKey = new Map();
  const children = new Map();
  for (const row of sourceRows) {
    const key = row[1];
    if (typeof key !== "string" || !key) continue;
    byKey.set(key, row);
    if (row[7]) {
      const siblings = children.get(row[7]);
      if (siblings) siblings.push(key);
      else children.set(row[7], [key]);
    }
  }

  const directClosure = new Map();
  for (const row of sourceRows) {
    const classified = classifyAdmissionName(row[0]);
    if (classified?.kind === "closure") {
      directClosure.set(row[1], classified.detail);
    }
  }

  /* A closed parent closes the area below it. This is why the blocked count is
     larger than the number of names that literally say "closed". */
  const closureBlocked = new Map();
  for (const [key, detail] of directClosure) {
    closureBlocked.set(key, {
      reason: "known_closure_or_no_access",
      detail,
    });
  }
  const inherited = new Set();
  function blockDescendants(key) {
    for (const child of children.get(key) ?? []) {
      if (closureBlocked.has(child)) {
        if (!directClosure.has(child)) {
          closureBlocked.set(child, {
            reason: "parent_known_closure_or_no_access",
            detail: "a parent is explicitly closed, private or no-access",
          });
        }
        if (!inherited.has(child)) {
          inherited.add(child);
          blockDescendants(child);
        }
        continue;
      }
      inherited.add(child);
      closureBlocked.set(child, {
        reason: "parent_known_closure_or_no_access",
        detail: "a parent is explicitly closed, private or no-access",
      });
      blockDescendants(child);
    }
  }
  for (const key of directClosure.keys()) blockDescendants(key);

  /* Test/placeholder rows are excluded as a separate admission class so a
     source-quality block is not misreported as a real closure. */
  const syntheticBlocked = new Map();
  for (const row of sourceRows) {
    if (!isSyntheticSourceRow(row)) continue;
    syntheticBlocked.set(row[1], {
      reason: "synthetic_source_record",
      detail: PLACEHOLDER_NAME_RE.test(row[0] ?? "")
        ? "placeholder_name"
        : "test_area_region",
    });
  }
  function blockSyntheticDescendants(key) {
    for (const child of children.get(key) ?? []) {
      if (syntheticBlocked.has(child)) continue;
      syntheticBlocked.set(child, {
        reason: "synthetic_source_record",
        detail: "a parent is an editorial test/placeholder record",
      });
      blockSyntheticDescendants(child);
    }
  }
  for (const key of [...syntheticBlocked.keys()]) blockSyntheticDescendants(key);

  const afterClosureRows = sourceRows.filter(
    (row) => !closureBlocked.has(row[1]) && !syntheticBlocked.has(row[1]),
  );
  const afterClosureActivity = buildActivityIndex(
    afterClosureRows,
    verifiedKeys,
  );

  const facilityBlocked = new Map();
  const facilityLeaves = [];
  const blockedFacilityContainers = [];
  const facilityContainers = [];
  const ambiguousLeaves = [];
  const reparentedParentByKey = new Map();
  for (const row of sourceRows) {
    if (closureBlocked.has(row[1]) || syntheticBlocked.has(row[1])) continue;
    const classified = classifyAdmissionName(row[0]);
    if (!classified) continue;
    const key = row[1];
    const activity = afterClosureActivity.hasActivity(key);
    const remainingChildren = (children.get(key) ?? []).filter(
      (child) => !closureBlocked.has(child),
    ).length;
    /* The source row keeps its child-bucket list after an admission reparent,
       so a re-run can still recognize a blocked facility container instead of
       reclassifying it as a leaf. */
    const declaredChildren =
      Array.isArray(row[8]) && row[8].length > 0;

    if (classified.kind === "facility") {
      if (!activity && remainingChildren === 0 && !declaredChildren) {
        facilityBlocked.set(key, {
          reason: "facility_or_tour_product",
          detail: classified.facilityKind,
        });
        facilityLeaves.push({
          key,
          name: row[0],
          kind: classified.facilityKind,
          country: row[2] || "Unknown",
        });
      } else if (!activity) {
        /* A facility container with no activity of its own is not an activity
           page. Block the container but keep its source-only child crags by
           moving them to the container's parent; do not delete the children. */
        facilityBlocked.set(key, {
          reason: "facility_or_tour_product",
          detail: `${classified.facilityKind}_container`,
        });
        blockedFacilityContainers.push({
          key,
          name: row[0],
          kind: classified.facilityKind,
          country: row[2] || "Unknown",
          childCount: remainingChildren,
        });
        for (const child of children.get(key) ?? []) {
          if (closureBlocked.has(child)) continue;
          if (!reparentedParentByKey.has(child)) {
            reparentedParentByKey.set(child, row[7] ?? null);
          }
        }
      } else {
        facilityContainers.push({
          key,
          name: row[0],
          kind: classified.facilityKind,
          childCount: remainingChildren,
          hasActivity: activity,
        });
      }
    } else if (classified.kind === "ambiguous") {
      if (!activity && remainingChildren === 0) {
        ambiguousLeaves.push({
          key,
          name: row[0],
          kind: classified.facilityKind,
          country: row[2] || "Unknown",
        });
      }
    }
  }

  const blocked = new Map([
    ...closureBlocked,
    ...syntheticBlocked,
    ...facilityBlocked,
  ]);
  const publishedRows = sourceRows.filter((row) => !blocked.has(row[1]));
  const activity = buildActivityIndex(publishedRows, verifiedKeys);

  const facilityContainersWithoutActivity = facilityContainers.filter(
    (container) => !container.hasActivity,
  );
  const unresolvedFacilityNames = ambiguousLeaves;
  const accessReview = publishedRows
    .map((row) => ({
      key: row[1],
      name: row[0],
      country: row[2] || "Unknown",
      labels: accessReviewLabels(row[0]),
    }))
    .filter((entry) => entry.labels.length > 0);

  const activityUnresolved = publishedRows
    .filter((row) => !activity.hasActivity(row[1]))
    .map((row) => ({
      key: row[1],
      name: row[0],
      country: row[2] || "Unknown",
      reason: facilityContainersWithoutActivity.some(
        (container) => container.key === row[1],
      )
        ? "facility_container_without_activity"
        : unresolvedFacilityNames.some((entry) => entry.key === row[1])
          ? "facility_like_name_without_activity"
          : "source_only_no_activity",
    }));

  return {
    version: ADMISSION_VERSION,
    checked: sourceRows.length,
    blocked,
    closureBlocked,
    syntheticBlocked,
    facilityBlocked,
    directClosure,
    inheritedClosure: inherited,
    facilityLeaves,
    blockedFacilityContainers,
    facilityContainers,
    facilityContainersWithoutActivity,
    unresolvedFacilityNames,
    accessReview,
    activityUnresolved,
    reparentedParentByKey,
    activity,
    publishedRows,
  };
}
