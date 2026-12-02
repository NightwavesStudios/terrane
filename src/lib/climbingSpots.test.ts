import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { countryName } from "./countries";
import {
  bucketForKey,
  buildSpotHierarchyStats,
  cleanSourceName,
  climbingSpotKeyFromSlug,
  climbingSpotSlug,
  coordinateQualityOf,
  countSpotsByDiscipline,
  mountainProjectUrl,
  spotDisciplineSummary,
  spotHasDiscipline,
  spotRegionParts,
  spotRoleLabel,
  SPOT_DISCIPLINE_LABELS,
  type ClimbingSpot,
} from "./climbingSpots";

type RawSpot = [
  name: string,
  key: string,
  country: string,
  region: string,
  lat: number | null,
  lon: number | null,
  kind: string,
  parentKey: string | null,
  childBuckets: number[],
  disciplines: [code: string, count: number][],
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
        const [
          name,
          key,
          country,
          region,
          lat,
          lon,
          kind,
          parentKey,
          childBuckets,
          disciplines,
        ] = row;
        if (row.length !== 10) return `${key}: wrong field count`;
        if (!name || name.trim() !== name) return `${key}: bad name`;
        if (!/^(?:\d+|ob[0-9a-f]{12})$/.test(key)) return `${key}: bad key`;
        if (!country) return `${key}: missing country`;
        if (typeof region !== "string") return `${key}: bad region`;
        if (lat !== null && (lat < -90 || lat > 90)) return `${key}: bad lat`;
        if (lon !== null && (lon < -180 || lon > 180)) return `${key}: bad lon`;
        if (!["a", "c", "b"].includes(kind)) return `${key}: bad kind`;
        if (parentKey !== null && !/^(?:\d+|ob[0-9a-f]{12})$/.test(parentKey)) {
          return `${key}: bad parent key`;
        }
        if (!Array.isArray(childBuckets)) return `${key}: missing child buckets`;
        if (
          childBuckets.some(
            (bucket) =>
              !Number.isInteger(bucket) ||
              bucket < 0 ||
              bucket >= CLIMBING_SPOTS_META.bucketCount,
          )
        ) {
          return `${key}: bad child bucket`;
        }
        if (new Set(childBuckets).size !== childBuckets.length) {
          return `${key}: repeated child bucket`;
        }
        if (!Array.isArray(disciplines)) return `${key}: missing disciplines`;
        const seenDisciplines = new Set<string>();
        for (const entry of disciplines) {
          if (!Array.isArray(entry) || entry.length !== 2) {
            return `${key}: bad discipline entry`;
          }
          const [code, total] = entry;
          if (!Object.prototype.hasOwnProperty.call(SPOT_DISCIPLINE_LABELS, code)) {
            return `${key}: unknown discipline ${code}`;
          }
          if (!Number.isInteger(total) || total <= 0) {
            return `${key}: bad discipline count`;
          }
          if (seenDisciplines.has(code)) {
            return `${key}: repeated discipline ${code}`;
          }
          seenDisciplines.add(code);
        }
        const sorted = [...disciplines].sort(
          (left, right) =>
            right[1] - left[1] || left[0].localeCompare(right[0]),
        );
        if (JSON.stringify(sorted) !== JSON.stringify(disciplines)) {
          return `${key}: disciplines are not count-sorted`;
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

  it("reports the coordinate, region and hierarchy coverage the page shows", () => {
    expect(rows.filter((row) => row[7] === null)).toHaveLength(
      CLIMBING_SPOTS_META.roots,
    );
    expect(rows.filter((row) => row[3].trim()).length).toBe(
      CLIMBING_SPOTS_META.withRegion,
    );

    const coordinates = { mapped: 0, coarse: 0, missing: 0 };
    for (const row of rows) {
      coordinates[coordinateQualityOf(row[4], row[5])] += 1;
    }
    expect(coordinates.mapped).toBe(CLIMBING_SPOTS_META.mappedCoordinates);
    expect(coordinates.coarse).toBe(CLIMBING_SPOTS_META.coarseCoordinates);
    expect(coordinates.missing).toBe(CLIMBING_SPOTS_META.missingCoordinates);
    expect(
      coordinates.mapped + coordinates.coarse + coordinates.missing,
    ).toBe(CLIMBING_SPOTS_META.count);

    /* A whole-degree point is a source default across the snapshot, not an
       accident of one row; the page relies on this count. */
    expect(coordinates.coarse).toBeGreaterThan(300);
    expect(coordinates.missing).toBeLessThan(10);
  });

  it("classifies a source coordinate without inventing precision", () => {
    expect(coordinateQualityOf(48.5, -115.25)).toBe("mapped");
    expect(coordinateQualityOf(54, -2)).toBe("coarse");
    expect(coordinateQualityOf(0, 0)).toBe("missing");
    expect(coordinateQualityOf(null, 10)).toBe("missing");
    expect(coordinateQualityOf(10, Number.NaN)).toBe("missing");
  });

  it("decodes source text and presents common country names", () => {
    expect(cleanSourceName("Exit 34: Middle Fork &amp; Taylor River")).toBe(
      "Exit 34: Middle Fork & Taylor River",
    );
    expect(cleanSourceName("  Two   spaces  ")).toBe("Two spaces");
    expect(cleanSourceName("-Camden Hills")).toBe("Camden Hills");
    expect(cleanSourceName("**Christmas Tree Pass Bouldering**")).toBe(
      "Christmas Tree Pass Bouldering",
    );
    expect(cleanSourceName("7. Garfield Crag")).toBe("Garfield Crag");
    expect(countryName("USA")).toBe("United States");
    expect(countryName("Lao People's Democratic Republic")).toBe("Laos");
    expect(countryName("Wales")).toBe("Wales");
  });

  it("counts the direct Mountain Project links the page advertises", () => {
    const linked = rows.filter((row) => /^\d+$/.test(row[1]));
    expect(linked).toHaveLength(CLIMBING_SPOTS_META.mountainProjectLinked);
    expect(linked.length).toBeGreaterThan(30_000);
  });

  it("keeps a trivial secondary style out of a catalogue row", () => {
    const boulders = {
      disciplines: [
        { id: "bouldering", count: 3482 },
        { id: "sport", count: 6 },
        { id: "trad", count: 5 },
      ],
    } as ClimbingSpot;
    expect(spotDisciplineSummary(boulders, 2)).toBe("Boulder");

    const mixed = {
      disciplines: [
        { id: "trad", count: 960 },
        { id: "bouldering", count: 325 },
        { id: "sport", count: 207 },
        { id: "aid", count: 106 },
      ],
    } as ClimbingSpot;
    expect(spotDisciplineSummary(mixed, 2)).toBe("Trad · Boulder");
    expect(
      spotDisciplineSummary({ disciplines: [] } as unknown as ClimbingSpot),
    ).toBe("");
  });

  it("counts the sourced disciplines the catalogue labels", () => {
    const withDisciplines = rows.filter((row) => row[9].length);
    expect(withDisciplines).toHaveLength(CLIMBING_SPOTS_META.withDisciplines);
    expect(withDisciplines.length).toBeGreaterThan(45_000);

    const codes = new Set(
      rows.flatMap((row) => row[9].map(([code]) => code)),
    );
    expect([...codes]).toEqual(
      expect.arrayContaining(["trad", "sport", "bouldering"]),
    );
  });

  it("filters and counts spots by their recorded style totals", () => {
    const boulders = {
      disciplines: [{ id: "bouldering", count: 40 }],
    } as ClimbingSpot;
    const mixed = {
      disciplines: [
        { id: "trad", count: 5 },
        { id: "bouldering", count: 2 },
      ],
    } as ClimbingSpot;
    const unrecorded = { disciplines: [] } as unknown as ClimbingSpot;

    expect(spotHasDiscipline(boulders, "bouldering")).toBe(true);
    expect(spotHasDiscipline(mixed, "bouldering")).toBe(true);
    expect(spotHasDiscipline(mixed, "sport")).toBe(false);

    const counts = countSpotsByDiscipline([boulders, mixed, unrecorded]);
    expect(counts.get("bouldering")).toBe(2);
    expect(counts.get("trad")).toBe(1);
    expect(counts.get("sport")).toBeUndefined();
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

  it("links every sub-area to a published parent and that parent's child shards", () => {
    const byKey = new Map(rows.map((row) => [row[1], row]));
    const problems: string[] = [];

    for (const row of rows) {
      const key = row[1];
      const parentKey = row[7];
      if (!parentKey) continue;
      const parent = byKey.get(parentKey);
      if (!parent) {
        problems.push(`${key}: parent ${parentKey} is not published`);
        continue;
      }
      /* OpenBeta can return a stale path token that differs from the parent's
         display name, so the link and the child-shard index are the checks. */
      if (!parent[8].includes(bucketForKey(key))) {
        problems.push(`${key}: parent does not list the child shard`);
      }
      if (problems.length >= 5) break;
    }

    expect(problems).toEqual([]);
  });

  it("finds a known crag and its published walls", () => {
    const parent = rows.find((row) => row[0] === "B. El Capitan");
    expect(parent).toBeDefined();
    if (!parent) return;
    const children = rows.filter((row) => row[7] === parent[1]);
    expect(children.map((row) => row[0])).toContain("4. East Buttress");
    expect(children.length).toBeGreaterThan(0);
    for (const child of children) {
      expect(parent[8]).toContain(bucketForKey(child[1]));
    }
  });

  it("counts the published hierarchy without inventing a level", () => {
    const root = {
      key: "root",
      name: "Root",
      parentKey: null,
      kind: "area",
      childBuckets: [0],
    } as ClimbingSpot;
    const child = {
      key: "child",
      name: "Child",
      parentKey: "root",
      kind: "crag",
      childBuckets: [0],
    } as ClimbingSpot;
    const grandchild = {
      key: "grandchild",
      name: "Grandchild",
      parentKey: "child",
      kind: "boulder_area",
      childBuckets: [],
    } as unknown as ClimbingSpot;
    const stats = buildSpotHierarchyStats([root, child, grandchild]);
    expect(stats.get("root")).toEqual({
      children: 1,
      descendants: 2,
      depth: 0,
    });
    expect(stats.get("child")).toEqual({
      children: 1,
      descendants: 1,
      depth: 1,
    });
    expect(stats.get("grandchild")).toEqual({
      children: 0,
      descendants: 0,
      depth: 2,
    });
  });

  it("distinguishes regional areas, crag groups and destinations", () => {
    const regional = { kind: "area", parentKey: null } as ClimbingSpot;
    const area = { kind: "area", parentKey: "root" } as ClimbingSpot;
    const destination = { kind: "area", parentKey: "root" } as ClimbingSpot;
    const crag = { kind: "crag", parentKey: "root" } as ClimbingSpot;
    const group = { kind: "crag", parentKey: "root" } as ClimbingSpot;
    const boulders = { kind: "boulder_area", parentKey: "root" } as ClimbingSpot;
    expect(spotRoleLabel(regional, { children: 3 })).toBe(
      "Regional climbing area",
    );
    expect(spotRoleLabel(area, { children: 2 })).toBe("Climbing area");
    expect(spotRoleLabel(destination)).toBe("Climbing destination");
    expect(spotRoleLabel(crag)).toBe("Crag");
    expect(spotRoleLabel(group, { children: 1 })).toBe("Crag group");
    expect(spotRoleLabel(boulders)).toBe("Bouldering area");
  });

  it("splits the source region breadcrumb without dropping an empty path", () => {
    expect(
      spotRegionParts({ region: "Colorado › Boulder › Flatirons › North" } as ClimbingSpot),
    ).toEqual(["Colorado", "Boulder", "Flatirons", "North"]);
    expect(spotRegionParts({ region: "" } as ClimbingSpot)).toEqual([]);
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
