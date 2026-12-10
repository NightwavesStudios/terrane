/**
 * Admit the parent area of a group of already-shown climbing sections.
 *
 * A parent row can be published yet not ship: it has no doability verdict of
 * its own. Its children still ship, so the map shows a heap of sections with
 * no crag above them, and a reader cannot tell what they belong to. The fix is
 * not to hide the sections and not to invent access evidence: the parent row
 * is admitted at tier 3, the same "source only" class the audit already uses
 * for a sourced row with no recorded climb total. It keeps its own name, point
 * and citation. Its own style totals stay its own; nothing is copied from the
 * children.
 *
 * The Mountain Project directory can name the parent. When its mirror holds a
 * name and point for the parent, the id and area type attach. When only the
 * published sitemap holds the name, the id attaches only if exactly one area
 * has that name. An ambiguous name never attaches an id, because two areas can
 * share it (for example The Palisades in Georgia and in the Bay Area).
 */

/** The tier a parent admitted on its own citation ships at. */
export const PARENT_SOURCE_TIER = 3;

/** Normalize a name to a sorted token key, so "Palisades, The" = "The Palisades". */
export function nameTokenKey(name) {
  return String(name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");
}

function distanceMeters(left, right) {
  const lat = ((left[4] + right[2]) / 2) * (Math.PI / 180);
  const dy = (right[2] - left[4]) * 111_320;
  const dx = (right[3] - left[5]) * 111_320 * Math.cos(lat);
  return Math.hypot(dx, dy);
}

/** Index the directory and the sitemap once; a per-family scan is too slow. */
function buildNameIndex(directory, sitemap) {
  const mirrored = new Map();
  for (const area of directory) {
    if (!Number.isFinite(area[2]) || !Number.isFinite(area[3])) continue;
    const key = nameTokenKey(area[1]);
    if (!key) continue;
    const list = mirrored.get(key) ?? [];
    list.push(area);
    mirrored.set(key, list);
  }
  const published = new Map();
  for (const area of sitemap) {
    const key = nameTokenKey(String(area[1]).replace(/-/g, " "));
    if (!key) continue;
    const list = published.get(key) ?? [];
    list.push(area);
    published.set(key, list);
  }
  return { mirrored, published };
}

function mirrorMatch(row, mirrored) {
  if (!Number.isFinite(row[4]) || !Number.isFinite(row[5])) return null;
  const key = nameTokenKey(row[0]);
  if (!key) return null;
  for (const area of mirrored.get(key) ?? []) {
    if (distanceMeters(row, area) <= 300) return area;
  }
  return null;
}

/**
 * Admit parent rows that hold at least two shown direct children.
 *
 * `rows` is the shard array; `shownKeys` is the set of keys the site ships.
 * The function mutates the rows it admits and returns a report. A parent that
 * already ships is left alone. A parent below the two-child threshold is left
 * alone, so a single lucky child does not pull in a region.
 */
export function admitParentRows({
  rows,
  shownKeys,
  directory = [],
  sitemap = [],
  cragByKey = new Map(),
}) {
  const byKey = new Map(rows.map((row) => [String(row[1]), row]));
  const index = buildNameIndex(directory, sitemap);
  const children = new Map();
  for (const row of rows) {
    if (row[10] === 0) continue;
    /* After the hierarchy fold, a section's evidence belongs to its crag, not
       to its immediate parent (which may itself be a section). */
    const parentKey =
      cragByKey.get(String(row[1])) ??
      (row[7] === null ? null : String(row[7]));
    if (!parentKey || !byKey.has(parentKey)) continue;
    const list = children.get(parentKey) ?? [];
    list.push(row);
    children.set(parentKey, list);
  }

  const ships = (row) => row[10] !== 0 && row[14] === 2;
  const isShown = (row) =>
    row[10] !== 0 &&
    (row[14] === 2 || row[14] === PARENT_SOURCE_TIER || shownKeys.has(String(row[1])));
  /* Only a section the site already ships on its own evidence can pull its
     parent in. A parent admitted by this pass must not lift its own parent,
     or the rule would walk up to a continent. */
  const isSection = (row) =>
    row[10] !== 0 && (ships(row) || shownKeys.has(String(row[1])));

  const admitted = [];
  const ambiguous = [];
  const counts = {
    families: 0,
    admitted: 0,
    directoryId: 0,
    directoryName: 0,
    sitemapUnique: 0,
    sitemapAmbiguous: 0,
    ownSource: 0,
    shownChildren: 0,
  };

  for (const [parentKey, kids] of children) {
    const parent = byKey.get(parentKey);
    if (!parent || parent[10] === 0 || isShown(parent)) continue;
    const shownKids = kids.filter(isSection);
    /* One shipped section is enough: the crag is the point that section
       belongs to, and without it the section has no point above it. */
    if (shownKids.length < 1) continue;
    counts.families += 1;
    counts.shownChildren += shownKids.length;

    let evidence = "own source";
    let attachedId = parent[15] ?? null;
    if (attachedId) {
      evidence = "directory id";
    } else {
      const mirrored = mirrorMatch(parent, index.mirrored);
      if (mirrored) {
        attachedId = String(mirrored[0]);
        parent[16] = mirrored[4] ?? parent[16] ?? null;
        evidence = "directory name";
      } else {
        const matches = index.published.get(nameTokenKey(parent[0])) ?? [];
        if (matches.length === 1) {
          attachedId = String(matches[0][0]);
          evidence = "sitemap name";
        } else if (matches.length > 1) {
          evidence = "own source (ambiguous directory name)";
          ambiguous.push({
            key: parentKey,
            name: parent[0],
            candidates: matches.map((area) => String(area[0])),
          });
        }
      }
    }

    parent[14] = PARENT_SOURCE_TIER;
    if (attachedId) parent[15] = String(attachedId);
    counts.admitted += 1;
    if (evidence === "directory id") counts.directoryId += 1;
    else if (evidence === "directory name") counts.directoryName += 1;
    else if (evidence === "sitemap name") counts.sitemapUnique += 1;
    else if (evidence.startsWith("own source (")) counts.sitemapAmbiguous += 1;
    else counts.ownSource += 1;
    admitted.push({
      key: parentKey,
      name: parent[0],
      evidence,
      mpId: parent[15] ?? null,
      mpAreaType: parent[16] ?? null,
      shownChildren: shownKids.length,
    });
  }

  admitted.sort((left, right) => left.key.localeCompare(right.key));
  ambiguous.sort((left, right) => left.key.localeCompare(right.key));
  return { rows, admitted, ambiguous, counts };
}
