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
  operator: string | null,
  openingHours: string | null,
  phone: string | null,
  address: string | null,
  wheelchair: string | null,
  capacity: number | null,
  systemKey: string,
  systemBuckets: number[],
  systemName: string,
  auditCode: number,
  accessCode: number,
  accessReason: string | null,
  accessQid: string | null,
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

function systemRows() {
  const systems = new Map<string, RawCave[]>();
  for (const row of rows) {
    const group = systems.get(row[19]);
    if (group) group.push(row);
    else systems.set(row[19], [row]);
  }
  return systems;
}

const publishedRows = rows.filter(
  (row) => [0, 1, 6].includes(row[22]) && row[23] === 0,
);
const publishedSystems = [...new Set(publishedRows.map((row) => row[19]))];

describe("cave entrance catalogue", () => {
  it("publishes every shard and matches the generated count", () => {
    expect(files).toHaveLength(CAVES_META.bucketCount);
    expect(rows).toHaveLength(CAVES_META.count);
    for (const { bucket } of buckets) expect(Number.isInteger(bucket)).toBe(true);
  });

  it("keeps every record an entrance with valid coordinates and codes", () => {
    expect(
      firstProblems((row) => {
        const [name, key, country, lat, lon, , , altNames] = row;
        if (row.length !== 26) return `${key}: wrong field count`;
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
        if (!Number.isInteger(row[22]) || row[22] < 0 || row[22] > 6) {
          return `${key}: bad audit code`;
        }
        if (!Number.isInteger(row[23]) || row[23] < 0 || row[23] > 2) {
          return `${key}: bad access code`;
        }
        if (row[23] === 0 && !row[24]) return `${key}: open without a reason`;
        if (row[25] !== null && !/^Q\d+$/.test(row[25])) {
          return `${key}: bad access item`;
        }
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

  it("assigns every entrance to one cave record with its member shards", () => {
    const byKey = new Map(rows.map((row) => [row[1], row]));
    const problems: string[] = [];

    for (const [systemKey, members] of systemRows()) {
      const primary = byKey.get(systemKey);
      if (!primary) {
        problems.push(`${systemKey}: missing primary record`);
        continue;
      }
      for (const row of members) {
        const [, key, , , , , , , , , , , , , , , , , , , bucketsForCave, systemName] =
          row;
        if (primary[19] !== systemKey) {
          problems.push(`${key}: primary is not its own cave`);
        }
        if (!systemName || systemName !== primary[21]) {
          problems.push(`${key}: cave name mismatch`);
        }
        if (row[22] !== primary[22]) {
          problems.push(`${key}: audit code mismatch`);
        }
        if (row[23] !== primary[23]) {
          problems.push(`${key}: access code mismatch`);
        }
        if (!Array.isArray(bucketsForCave) || !bucketsForCave.length) {
          problems.push(`${key}: no member shards`);
        }
      }
      const listed = members[0][20];
      const actual = [
        ...new Set(members.map((row) => caveBucketForKey(row[1]))),
      ].sort((a, b) => a - b);
      if (JSON.stringify(listed) !== JSON.stringify(actual)) {
        problems.push(`${systemKey}: member shard list mismatch`);
      }
    }

    expect(problems.slice(0, 5)).toEqual([]);
    expect(systemRows().size).toBe(CAVES_META.systems);
    expect(
      [...systemRows().values()].filter((members) => members.length > 1).length,
    ).toBe(CAVES_META.multiEntrance);
  });

  it("publishes only admitted identities with positive public-access evidence", () => {
    const systems = systemRows();
    const count = (code: number) =>
      [...systems.values()].filter((members) => members[0][22] === code).length;
    expect(count(2)).toBe(CAVES_META.needsReview);
    expect(count(3)).toBe(CAVES_META.duplicateCaves);
    expect(count(4)).toBe(CAVES_META.invalidCaves);
    expect(count(5)).toBe(CAVES_META.sensitiveCaves);
    expect(count(6)).toBe(CAVES_META.guidedCaves);

    expect(publishedRows).toHaveLength(CAVES_META.publishedCount);
    expect(publishedSystems).toHaveLength(CAVES_META.publishedSystems);
    expect(new Set(publishedRows.map((row) => row[2])).size).toBe(
      CAVES_META.publishedCountries,
    );
    expect(CAVES_META.publishedCount).toBeLessThan(CAVES_META.count);
    expect(publishedRows.every((row) => row[23] === 0)).toBe(true);

    const publishedCode = (code: number) =>
      new Set(
        publishedRows.filter((row) => row[22] === code).map((row) => row[19]),
      ).size;
    expect(publishedCode(0)).toBe(CAVES_META.verifiedDestinations);
    expect(publishedCode(1)).toBe(CAVES_META.verifiedCaves);
    expect(publishedCode(6)).toBe(CAVES_META.guidedCaves);
    expect(
      publishedCode(0) + publishedCode(1) + publishedCode(6),
    ).toBe(CAVES_META.publishedSystems);

    const openRows = rows.filter((row) => row[23] === 0);
    const openSystems = new Set(openRows.map((row) => row[19]));
    expect(openRows).toHaveLength(CAVES_META.openAccessEntrances);
    expect(openSystems.size).toBe(CAVES_META.openAccessSystems);
    expect(openSystems.size).toBeGreaterThan(CAVES_META.publishedSystems);
    expect(rows.filter((row) => row[23] === 1)).toHaveLength(
      CAVES_META.accessUnknownEntrances,
    );
    expect(rows.filter((row) => row[23] === 2)).toHaveLength(
      CAVES_META.closedAccessEntrances,
    );
  });

  it("keeps the Wikidata-only show-cave additions stable and sourced", () => {
    const systems = systemRows();
    const wikidataOnly = [...systems.entries()].filter(
      ([, members]) =>
        members[0][23] === 0 &&
        members.every(
          (row) => !row[12] && row[10] && row[10] === row[25],
        ),
    );
    expect(wikidataOnly).toHaveLength(CAVES_META.showCaveAdded);
    for (const [key, members] of wikidataOnly) {
      expect(members[0][21], `${key}: addition has no name`).not.toBe("");
      expect(members[0][19]).toBe(key);
      expect(members[0][24]).toMatch(/show cave/i);
    }
    expect(CAVES_META.showCaveLinked + CAVES_META.showCaveAdded).toBeLessThanOrEqual(
      CAVES_META.showCaveItems,
    );
    expect(CAVES_META.showCaveUnresolved).toBeGreaterThan(0);
  });

  it("counts the named, linked and visitor-data records the page advertises", () => {
    const named = rows.filter((row) => row[0]).length;
    const linked = rows.filter(
      (row) =>
        (row[11] !== null && row[12] !== null) ||
        row[8] ||
        row[9] ||
        row[10],
    ).length;
    const direct = rows.filter(
      (row) =>
        row[8] ||
        row[13] ||
        row[14] ||
        row[15] ||
        row[16] ||
        row[17] ||
        row[18] !== null,
    ).length;
    expect(named).toBe(CAVES_META.named);
    expect(linked).toBe(CAVES_META.withLinks);
    expect(direct).toBe(CAVES_META.withDirectData);
    expect(linked).toBeGreaterThan(60_000);
    expect(CAVES_META.multiEntrance).toBeGreaterThan(800);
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
