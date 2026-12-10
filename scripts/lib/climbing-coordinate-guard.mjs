/**
 * Guard map points against regional-default coordinates.
 *
 * A whole-degree point or a point with a zero decimal is the shape a source
 * uses for a region, not for a crag. Such a row keeps its page and its styles
 * but it must not hold a map point. A source can state an exact integer point;
 * that rare case is listed with its source URL and both numbers in
 * `data/climbing/coordinate-point-allowlist.json`.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const ALLOWLIST_FILE = "data/climbing/coordinate-point-allowlist.json";

/** True for a whole degree or a coordinate with a zero decimal. */
export function isRegionalDefaultPoint(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    (Number.isInteger(lat) || Number.isInteger(lon))
  );
}

/** Read the small source-exact allowlist. A missing file means no exceptions. */
export function loadCoordinateAllowlist(root = process.cwd()) {
  const file = path.join(root, ALLOWLIST_FILE);
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, "utf8")).rows ?? {};
}

/**
 * The source gives exactly this point when the row is allowlisted, the source
 * URL matches, and both coordinates match the recorded values.
 */
export function sourceGivesExactPoint(row, allowlist = {}) {
  const entry = allowlist[String(row[1])];
  if (!entry) return false;
  if (entry.source !== String(row[13] ?? "")) return false;
  return Number(entry.lat) === Number(row[4]) && Number(entry.lon) === Number(row[5]);
}

/** Published map points that still use a regional default. */
export function falsePins(rows, allowlist = {}) {
  return rows.filter(
    (row) =>
      row[10] !== 0 &&
      row[17] === 1 &&
      isRegionalDefaultPoint(row[4], row[5]) &&
      !sourceGivesExactPoint(row, allowlist),
  );
}

/**
 * Remove the false pin from every such row. The row stays published and keeps
 * its page; only field 17 changes. Returns the rows that were suppressed.
 */
export function suppressRegionalDefaultPoints(rows, allowlist = {}) {
  const suppressed = falsePins(rows, allowlist);
  for (const row of suppressed) row[17] = 0;
  return suppressed;
}
