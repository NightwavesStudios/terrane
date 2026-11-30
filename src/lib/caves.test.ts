import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CAVES_META } from "../data/cavesMeta";
import {
  caveBucketForKey,
  caveKeyFromSlug,
  caveSlug,
  wikipediaSearchUrl,
} from "./caves";

type RawCave = [
  name: string,
  key: string,
  country: string,
  lat: number,
  lon: number,
  elevationM: number | null,
  description: string | null,
  altNames: string[],
  website: string | null,
  wikipedia: string | null,
  wikidata: string | null,
  osmType: string | null,
  osmId: number | null,
];

const directory = path.join(process.cwd(), "data", "caves");
const files = readdirSync(directory)
  .filter((file) => file.endsWith(".json"))
  .sort();
const buckets = files.map((file) => ({
  bucket: Number(path.basename(file, ".json")),
  rows: JSON.parse(
    readFileSync(path.join(directory, file), "utf8"),
  ) as RawCave[],
}));
const rows = buckets.flatMap((entry) => entry.rows);

function firstProblems(check: (row: RawCave) => string | null): string[] {
  const problems: string[] = [];
  for (const row of rows) {
    const problem = check(row);
    if (problem) {
      problems.push(problem);
      if (problems.length >= 5) break;
    }
  }
  return problems;
}

describe("cave entrance catalogue", () => {
  it("publishes every shard and matches the generated count", () => {
    expect(files).toHaveLength(CAVES_META.bucketCount);
    expect(rows).toHaveLength(CAVES_META.count);
    for (const { bucket } of buckets) expect(Number.isInteger(bucket)).toBe(true);
  });

  it("keeps every record an entrance with valid coordinates", () => {
    expect(
      firstProblems((row) => {
        const [name, key, country, lat, lon, , , altNames] = row;
        if (row.length !== 13) return `${key}: wrong field count`;
        if (typeof name !== "string") return `${key}: bad name`;
        if (!/^(?:[nwr]\d+|h[0-9a-f]{12})$/.test(key)) return `${key}: bad key`;
        if (!country || country.trim() !== country) {
          return `${key}: bad country`;
        }
        if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
          return `${key}: bad latitude`;
        }
        if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
          return `${key}: bad longitude`;
        }
        if (!Array.isArray(altNames)) return `${key}: bad alternative names`;
        return null;
      }),
    ).toEqual([]);
  });

  it("keeps keys unique, slugs unique and every row in its declared bucket", () => {
    const keys = new Set<string>();
    const slugs = new Set<string>();
    const problems: string[] = [];

    for (const { bucket, rows: bucketRows } of buckets) {
      for (const row of bucketRows) {
        const [name, key] = row;
        if (keys.has(key)) problems.push(`${key}: duplicate key`);
        keys.add(key);
        if (caveBucketForKey(key) !== bucket) {
          problems.push(`${key}: wrong bucket`);
        }
        const slug = caveSlug(name, key);
        if (slugs.has(slug)) problems.push(`${slug}: duplicate slug`);
        slugs.add(slug);
      }
    }

    expect(problems.slice(0, 5)).toEqual([]);
    expect(keys.size).toBe(rows.length);
    expect(slugs.size).toBe(rows.length);
  });

  it("counts the named and exactly linked entrances the page advertises", () => {
    const named = rows.filter((row) => row[0]).length;
    const linked = rows.filter(
      (row) =>
        (row[11] !== null && row[12] !== null) ||
        row[8] ||
        row[9] ||
        row[10],
    ).length;
    expect(named).toBe(CAVES_META.named);
    expect(linked).toBe(CAVES_META.withLinks);
    expect(linked).toBeGreaterThan(60_000);
  });

  it("round-trips a cave slug and rejects peak and spot slugs", () => {
    expect(caveKeyFromSlug("eisensteinhohle-n123456")).toBe("n123456");
    expect(caveKeyFromSlug("unnamed-cave-h0123456789ab")).toBe(
      "h0123456789ab",
    );
    expect(caveKeyFromSlug("mount-washington")).toBeNull();
    expect(caveKeyFromSlug("griffin-falls-105923472")).toBeNull();
  });

  it("builds a Wikipedia search only for a named entrance", () => {
    expect(wikipediaSearchUrl("Eisensteinhöhle")).toContain(
      "en.wikipedia.org/w/index.php?search=",
    );
    expect(wikipediaSearchUrl("")).toBeNull();
  });
});
