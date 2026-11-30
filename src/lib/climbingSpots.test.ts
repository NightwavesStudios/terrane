import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import {
  bucketForKey,
  climbingSpotKeyFromSlug,
  climbingSpotSlug,
  mountainProjectUrl,
} from "./climbingSpots";

type RawSpot = [
  name: string,
  key: string,
  country: string,
  region: string,
  lat: number | null,
  lon: number | null,
  kind: string,
];

const directory = path.join(process.cwd(), "data", "climbing-spots");
const files = readdirSync(directory)
  .filter((file) => file.endsWith(".json"))
  .sort();

const buckets = files.map((file) => ({
  bucket: Number(path.basename(file, ".json")),
  rows: JSON.parse(
    readFileSync(path.join(directory, file), "utf8"),
  ) as RawSpot[],
}));
const rows = buckets.flatMap((entry) => entry.rows);

/** Collect the first few failures so one assertion covers the whole snapshot. */
function firstProblems(rowsToCheck: RawSpot[], check: (row: RawSpot) => string | null) {
  const problems: string[] = [];
  for (const row of rowsToCheck) {
    const problem = check(row);
    if (problem) {
      problems.push(problem);
      if (problems.length >= 5) break;
    }
  }
  return problems;
}

describe("climbing spot catalogue", () => {
  it("publishes every shard and matches the generated count", () => {
    expect(files).toHaveLength(CLIMBING_SPOTS_META.bucketCount);
    expect(rows).toHaveLength(CLIMBING_SPOTS_META.count);
    for (const { bucket } of buckets) expect(Number.isInteger(bucket)).toBe(true);
  });

  it("keeps every record a location, not a route", () => {
    expect(
      firstProblems(rows, (row) => {
        const [name, key, country, region, lat, lon, kind] = row;
        if (row.length !== 7) return `${key}: wrong field count`;
        if (!name || name.trim() !== name) return `${key}: bad name`;
        if (!/^(?:\d+|ob[0-9a-f]{12})$/.test(key)) return `${key}: bad key`;
        if (!country) return `${key}: missing country`;
        if (typeof region !== "string") return `${key}: bad region`;
        if (lat !== null && (lat < -90 || lat > 90)) return `${key}: bad lat`;
        if (lon !== null && (lon < -180 || lon > 180)) return `${key}: bad lon`;
        if (!["a", "c", "b"].includes(kind)) return `${key}: bad kind`;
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
        if (bucketForKey(key) !== bucket) problems.push(`${key}: wrong bucket`);
        const slug = climbingSpotSlug(name, key);
        if (slugs.has(slug)) problems.push(`${slug}: duplicate slug`);
        slugs.add(slug);
      }
    }

    expect(problems.slice(0, 5)).toEqual([]);
    expect(keys.size).toBe(rows.length);
    expect(slugs.size).toBe(rows.length);
  });

  it("counts the direct Mountain Project links the page advertises", () => {
    const linked = rows.filter((row) => /^\d+$/.test(row[1]));
    expect(linked).toHaveLength(CLIMBING_SPOTS_META.mountainProjectLinked);
    expect(linked.length).toBeGreaterThan(30_000);
  });

  it("builds a direct area URL only from a published Mountain Project id", () => {
    expect(mountainProjectUrl("Griffin Falls", "105923472")).toBe(
      "https://www.mountainproject.com/area/105923472",
    );
    expect(mountainProjectUrl("Kalymnos", "obefcc68afad61")).toBe(
      "https://www.mountainproject.com/search?q=Kalymnos",
    );
  });

  it("round-trips a spot slug and rejects a peak slug", () => {
    expect(climbingSpotKeyFromSlug("kalymnos-obefcc68afad61")).toBe(
      "obefcc68afad61",
    );
    expect(climbingSpotKeyFromSlug("griffin-falls-105923472")).toBe("105923472");
    expect(climbingSpotKeyFromSlug("mount-washington")).toBeNull();
  });

  it("keeps known places and excludes the country node", () => {
    const names = new Set(rows.map((row) => row[0]));
    for (const name of [
      "Griffin Falls",
      "Yosemite Valley",
      "Kalymnos",
      "Rocklands",
    ]) {
      expect(names.has(name), name).toBe(true);
    }
    /* A crag may legitimately share a state's name; the country node itself
       must never be published as a spot. */
    expect(names.has("USA")).toBe(false);
  });
});
