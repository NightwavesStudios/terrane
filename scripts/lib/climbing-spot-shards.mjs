/**
 * Read and write the app's climbing spot shards.
 *
 * The shards are the audited catalogue the site loads. Each row is a fixed
 * tuple; fields 0-14 are the audited record and fields 15-16 are the Mountain
 * Project directory attachment added by
 * `scripts/climbing/attach-mountain-project.mjs`:
 *
 *   0 name | 1 key | 2 country | 3 region | 4 lat | 5 lon | 6 kind
 *   7 parentKey | 8 childBuckets | 9 styles | 10 auditCode | 11 article
 *   12 hasRecorded | 13 sourceUrl | 14 sourceTier | 15 mpId | 16 mpAreaType
 *
 * Every helper here is pure and offline. Two runs over the same rows write the
 * same bytes, which is what the spot-build determinism check relies on.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const BUCKET_COUNT = 32;
export const DATA_DIR = "data/climbing-spots";

/** Load all 32 shards in bucket order, rows in their stored order. */
export function loadShards(root = process.cwd()) {
  const directory = path.join(root, DATA_DIR);
  const files = readdirSync(directory)
    .filter((name) => /^\d+\.json$/.test(name))
    .sort((left, right) => Number(left.split(".")[0]) - Number(right.split(".")[0]));
  const shards = [];
  for (const file of files) {
    shards.push(JSON.parse(readFileSync(path.join(directory, file), "utf8")));
  }
  return shards;
}

/** Flatten the shards into one list of rows. */
export function loadRows(root = process.cwd()) {
  return loadShards(root).flat();
}

/** The bucket a key hashes to; mirrors the audit's rule exactly. */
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

/** Write the shards in the audit's canonical bucket and key order. */
export function writeShards(rows, root = process.cwd()) {
  const buckets = Array.from({ length: BUCKET_COUNT }, () => []);
  for (const row of rows) buckets[bucketOf(String(row[1]))].push(row);
  const directory = path.join(root, DATA_DIR);
  for (let index = 0; index < BUCKET_COUNT; index += 1) {
    const sorted = buckets[index].sort((left, right) =>
      keyOrder(String(left[1]), String(right[1])),
    );
    const body =
      "[\n" +
      sorted.map((row) => JSON.stringify(row)).join(",\n") +
      (sorted.length ? "\n" : "") +
      "]\n";
    writeFileSync(path.join(directory, `${index}.json`), body, "utf8");
  }
}

/** Lower-case words with diacritics and punctuation removed. */
export function normalizedName(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Great-circle distance in metres between two rows. */
export function distanceMeters(left, right) {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (right[4] - left[4]) * rad;
  const dLon = (right[5] - left[5]) * rad;
  const lat1 = left[4] * rad;
  const lat2 = right[4] * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Recorded route/problem total a row carries, across all styles. */
export function recordedTotal(row) {
  return (row[9] ?? []).reduce((sum, entry) => sum + (Number(entry[1]) || 0), 0);
}

/** A stable JSON file writer: two spaces, one trailing newline. */
export function writeJsonFile(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
