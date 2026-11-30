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
        if (row.length !== 23) return `${key}: wrong field count`;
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
        if (!Number.isInteger(row[22]) || row[22] < 0 || row[22] > 5) {
          return `${key}: bad audit code`;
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
    const systems = new Map<string, RawCave[]>();
    const problems: string[] = [];

    for (const row of rows) {
      const [, key, , , , , , , , , , , , , , , , , , systemKey, bucketsForCave, systemName] =
        row;
      const primary = byKey.get(systemKey);
      if (!primary) {
        problems.push(`${key}: missing cave ${systemKey}`);
        continue;
      }
      if (primary[19] !== systemKey) {
        problems.push(`${key}: primary is not its own cave`);
      }
      if (!systemName || systemName !== primary[21]) {
        problems.push(`${key}: cave name mismatch`);
      }
      if (row[22] !== primary[22]) {
        problems.push(`${key}: audit code mismatch`);
      }
      if (!Array.isArray(bucketsForCave) || !bucketsForCave.length) {
        problems.push(`${key}: no member shards`);
      }
      const group = systems.get(systemKey);
      if (group) group.push(row);
      else systems.set(systemKey, [row]);
    }

    for (const [systemKey, members] of systems) {
      const listed = members[0][20];
      const actual = [
        ...new Set(members.map((row) => caveBucketForKey(row[1]))),
      ].sort((a, b) => a - b);
      if (JSON.stringify(listed) !== JSON.stringify(actual)) {
        problems.push(`${systemKey}: member shard list mismatch`);
      }
    }

    expect(problems.slice(0, 5)).toEqual([]);
    expect(systems.size).toBe(CAVES_META.systems);
    expect(
      [...systems.values()].filter((members) => members.length > 1).length,
    ).toBe(CAVES_META.multiEntrance);
  });

  it("matches every audit class and publishes only admitted records", () => {
    const systems = new Map<string, RawCave[]>();
    for (const row of rows) {
      const group = systems.get(row[19]);
      if (group) group.push(row);
      else systems.set(row[19], [row]);
    }
    const byCode = new Map<number, RawCave[]>();
    for (const members of systems.values()) {
      const code = members[0][22];
      const group = byCode.get(code);
      if (group) group.push(members[0]);
      else byCode.set(code, [members[0]]);
    }
    const count = (code: number) => byCode.get(code)?.length ?? 0;
    expect(count(0)).toBe(CAVES_META.verifiedDestinations);
    expect(count(1)).toBe(CAVES_META.verifiedCaves);
    expect(count(2)).toBe(CAVES_META.needsReview);
    expect(count(3)).toBe(CAVES_META.duplicateCaves);
    expect(count(4)).toBe(CAVES_META.invalidCaves);
    expect(count(5)).toBe(CAVES_META.sensitiveCaves);

    const publishedRows = rows.filter((row) => row[22] === 0 || row[22] === 1);
    const publishedSystems = new Set(publishedRows.map((row) => row[19]));
    expect(publishedRows).toHaveLength(CAVES_META.publishedCount);
    expect(publishedSystems.size).toBe(CAVES_META.publishedSystems);
    expect(new Set(publishedRows.map((row) => row[2])).size).toBe(
      CAVES_META.publishedCountries,
    );
    expect(CAVES_META.publishedCount).toBeLessThan(CAVES_META.count);

    const publishedByIdentity = new Map<string, boolean>();
    for (const row of publishedRows) {
      const stableIdentity =
        (row[11] !== null && row[12] !== null) || row[8] || row[9] || row[10];
      publishedByIdentity.set(
        row[19],
        Boolean(publishedByIdentity.get(row[19]) || stableIdentity),
      );
      expect(row[0].trim(), `${row[1]}: published without a name`).not.toBe("");
      expect(row[0].trim().toLowerCase()).not.toBe("unnamed cave");
    }
    expect(
      [...publishedByIdentity].filter(([, stable]) => !stable).map(([key]) => key),
    ).toEqual([]);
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
