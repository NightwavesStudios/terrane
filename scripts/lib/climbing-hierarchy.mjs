/**
 * Fold the published hierarchy into one map point per crag.
 *
 * The hierarchy edge is the truth. A row whose parent is a published climbing
 * place is a section of that place, whatever its name, distance or climb count.
 * Sections keep their page and their own styles; they lose their map point, and
 * their styles add to the crag so the "areas you can X" totals stay honest.
 *
 * The crag is the highest ancestor that is still a climbing place: its own
 * parent is a region, state or country. A region is a root row, a row whose
 * name is its own region breadcrumb (a state), or a row named with an
 * administrative word (metro, county, province, region) whose parent is a root
 * or another region. A region never becomes a climbing point.
 *
 * "Area" alone is not an administrative word. A crag can be named
 * "Bob Callan Trail - Bridge Area" or "Trump's Wall Area"; those are climbing
 * places, not regions. "Country" alone is not one either: "Wine Country" is a
 * climbing area. A real country is caught by the breadcrumb rule.
 *
 * A land-manager row with published children is administrative too: a national
 * park, state park, forest, wilderness, preserve, reservation or management
 * area is a place on the map, not a crag. Its children are the climbing
 * places, and each child branch keeps its own point. A row with no published
 * child is a standalone crag named after the land unit, so it keeps its point.
 */

import {
  isRegionalDefaultPoint,
  sourceGivesExactPoint,
} from "./climbing-coordinate-guard.mjs";

const REGION_NAME_RE =
  /(?:^|[\s-])(?:metro|metropolitan|county|province|region)(?:$|[\s-])/i;

const LAND_MANAGER_RE = new RegExp(
  [
    "national\\s+(?:park|forest|monument|wilderness|preserve|seashore|lakeshore|grassland|recreation\\s+area|scenic\\s+area|wildlife\\s+refuge)",
    "state\\s+(?:park|forest|monument|preserve|natural\\s+area|recreation\\s+area|wildlife\\s+management\\s+area)",
    "provincial\\s+park",
    "territorial\\s+park",
    "wilderness(?:\\s+area)?$",
    "wildlife\\s+management\\s+area",
    "management\\s+area",
    "conservation\\s+(?:area|park)",
    "natural\\s+area",
    "scenic\\s+area",
    "recreation\\s+area",
    "preserve",
    "reservation",
  ].join("|"),
  "i",
);

export function isLandManagerName(name) {
  return LAND_MANAGER_RE.test(String(name ?? "").trim());
}

/** The area type the apply writes on a directory container row. */
const CONTAINER_AREA_TYPE = "region";

/**
 * True when a row is a container, not a climbing place: a directory row that
 * the apply marked as a level 1 or level 2 area, or a directory row whose name
 * is its own country. A container never holds a map point, and each of its
 * children keeps its own point.
 */
export function isContainerRow(row) {
  if (String(row[16] ?? "").trim().toLowerCase() === CONTAINER_AREA_TYPE) {
    return true;
  }
  /* Only a row attached to the directory can be judged by its name. */
  if (!row[15]) return false;
  const name = normalizedName(row[0]);
  const country = normalizedName(row[2]);
  return Boolean(name && country && name === country);
}

export function normalizedName(name) {
  return String(name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Mark the rows that are regions, states or countries rather than crags.
 * A root is a region. A row whose name equals its region breadcrumb is a
 * state. A row named like an administrative area is a region when its parent
 * is a root or another region.
 */
export function regionKeys(rows) {
  const byKey = new Map(rows.map((row) => [String(row[1]), row]));
  const regions = new Set();
  const isRegion = (row) => regions.has(String(row[1]));
  /* A land manager is administrative only when it is a container. */
  const hasPublishedChild = new Set();
  for (const row of rows) {
    if (row[10] !== 0 && row[7] !== null && row[7] !== undefined) {
      hasPublishedChild.add(String(row[7]));
    }
  }
  /* Roots first, then walk down so a child can see its parent's class. */
  const ordered = [...rows].sort(
    (left, right) => depthOf(left, byKey) - depthOf(right, byKey),
  );
  for (const row of ordered) {
    const key = String(row[1]);
    /* A directory container is a country or region by the source's own
       level, so it is a region whatever its children make it look like. */
    if (isContainerRow(row)) {
      regions.add(key);
      continue;
    }
    const parent = row[7] === null ? null : byKey.get(String(row[7]));
    const name = normalizedName(row[0]);
    const region = normalizedName(row[3]);
    /* Only a land manager at the top of a family is administrative. One
       nested inside a crag is a section of that crag, so its own sub-areas
       must not become new family points. */
    if (
      hasPublishedChild.has(key) &&
      isLandManagerName(row[0]) &&
      (!parent || isRegion(parent))
    ) {
      regions.add(key);
      continue;
    }
    /* A root is a state or country only when its name is its own region
       breadcrumb (Georgia, California). A root named High Sierra is a
       climbing area, not an administrative row. */
    if (!parent) {
      if (name && name === region) regions.add(key);
      continue;
    }
    if (name && name === region) {
      regions.add(key);
      continue;
    }
    if (
      REGION_NAME_RE.test(String(row[0]).trim()) &&
      (isRegion(parent) || parent[7] === null)
    ) {
      regions.add(key);
    }
  }
  return regions;
}

function depthOf(row, byKey) {
  let depth = 0;
  let cursor = row;
  const seen = new Set();
  while (cursor?.[7] !== null && cursor?.[7] !== undefined) {
    const key = String(cursor[1]);
    if (seen.has(key)) break;
    seen.add(key);
    cursor = byKey.get(String(cursor[7]));
    if (!cursor) break;
    depth += 1;
  }
  return depth;
}

/**
 * The crag a row belongs to: the highest ancestor below the topmost region.
 * Returns the row itself when it is already that crag, and null for a region.
 */
export function cragOf(row, byKey, regions) {
  if (regions.has(String(row[1]))) return null;
  let crag = row;
  let cursor = row;
  const seen = new Set();
  while (cursor?.[7] !== null && cursor?.[7] !== undefined) {
    const parent = byKey.get(String(cursor[7]));
    if (!parent) break;
    if (regions.has(String(parent[1]))) break;
    if (seen.has(String(parent[1]))) break;
    seen.add(String(parent[1]));
    crag = parent;
    cursor = parent;
  }
  return crag;
}

/**
 * Set field 17 (`mapPoint`) on every published row and add each section's
 * styles to its crag. The child keeps its own styles for its page.
 */
export function foldHierarchy(rows, base = new Map(), options = {}) {
  const allowlist = options.allowlist ?? {};
  const byKey = new Map(rows.map((row) => [String(row[1]), row]));
  /* Keep each row's own styles once, so a second run adds the same sections
     to the same crag instead of counting them twice. */
  for (const row of rows) {
    const key = String(row[1]);
    if (!base.has(key)) base.set(key, (row[9] ?? []).map(([s, c]) => [s, c]));
  }
  const regions = regionKeys(rows.filter((row) => row[10] !== 0));
  const additions = new Map();
  const sections = [];
  let regionRows = 0;
  let sectionRows = 0;
  let cragRows = 0;
  const suppressed = [];

  for (const row of rows) {
    while (row.length < 18) row.push(null);
    if (row[10] === 0) {
      row[17] = 0;
      continue;
    }
    if (regions.has(String(row[1]))) {
      row[17] = 0;
      regionRows += 1;
      continue;
    }
    const crag = cragOf(row, byKey, regions);
    if (!crag || String(crag[1]) === String(row[1])) {
      /* A regional-default point is not a crag pin. Keep the row published
         and give it no point; only a source-exact allowlist entry passes. */
      if (
        isRegionalDefaultPoint(row[4], row[5]) &&
        !sourceGivesExactPoint(row, allowlist)
      ) {
        row[17] = 0;
        sectionRows += 1;
        suppressed.push({
          key: String(row[1]),
          name: row[0],
          lat: row[4],
          lon: row[5],
          sourceUrl: row[13] ?? null,
        });
        continue;
      }
      row[17] = 1;
      cragRows += 1;
      continue;
    }
    row[17] = 0;
    sectionRows += 1;
    const totals = additions.get(String(crag[1])) ?? {};
    for (const [style, count] of base.get(String(row[1])) ?? []) {
      totals[style] = (totals[style] ?? 0) + (Number(count) || 0);
    }
    additions.set(String(crag[1]), totals);
    sections.push({
      key: String(row[1]),
      name: row[0],
      cragKey: String(crag[1]),
      cragName: crag[0],
    });
  }

  for (const [cragKey, added] of additions) {
    const crag = byKey.get(cragKey);
    if (!crag) continue;
    const totals = {};
    for (const [style, count] of base.get(cragKey) ?? []) {
      totals[style] = (totals[style] ?? 0) + count;
    }
    for (const [style, count] of Object.entries(added)) {
      totals[style] = (totals[style] ?? 0) + count;
    }
    crag[9] = Object.entries(totals)
      .filter(([, count]) => count > 0)
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  }

  sections.sort((left, right) => left.key.localeCompare(right.key));
  return {
    regions,
    additions,
    sections,
    counts: {
      mapPoints: cragRows,
      sections: sectionRows,
      regions: regionRows,
      cragsWithSections: additions.size,
      suppressedRegionalDefaults: suppressed.length,
    },
    suppressed,
  };
}
