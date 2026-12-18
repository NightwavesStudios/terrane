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
  countSpotsByCountry,
  countSpotsByDiscipline,
  mountainProjectUrl,
  rankSpotsByEvidence,
  rankSpotsForSearch,
  hasUnknownClimbingType,
  showsOsmOnlyBadge,
  spotDisciplineSummary,
  spotEvidenceOf,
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
  auditCode: 2 | 1 | 3 | 0,
  verifiedArticle: string | null,
  hasRecorded: 0 | 1,
  openBetaUrl: string | null,
  sourceTier: 1 | 2 | 3 | null,
  mpId: string | null,
  mpAreaType: string | null,
  mapPoint: 0 | 1,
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
const published = rows.filter((row) => row[10] !== 0);
const verified = rows.filter((row) => row[10] === 2);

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
    expect(rows).toHaveLength(CLIMBING_SPOTS_META.sourceCount);
    expect(published).toHaveLength(CLIMBING_SPOTS_META.count);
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
          auditCode,
          verifiedArticle,
          hasRecorded,
          openBetaUrl,
          sourceTier,
        ] = row;
        if (row.length !== 18) return `${key}: wrong field count`;
        if (row[17] !== 0 && row[17] !== 1) return `${key}: bad map point flag`;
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
        if (![2, 1, 3, 0].includes(auditCode)) {
          return `${key}: unknown audit code`;
        }
        if (auditCode === 2 && typeof verifiedArticle !== "string") {
          return `${key}: verified without an article`;
        }
        if (auditCode !== 2 && verifiedArticle !== null) {
          return `${key}: article on a non-verified row`;
        }
        if (hasRecorded !== 0 && hasRecorded !== 1) {
          return `${key}: invalid recorded flag`;
        }
        if (auditCode === 3 && hasRecorded !== 0) {
          return `${key}: source-only row with a recorded climb`;
        }
        if (
          openBetaUrl !== null &&
          !/^https:\/\/(?:openbeta\.io\/area\/[0-9a-f-]{36}|www\.mountainproject\.com\/area\/\d+|(?:www\.)?openstreetmap\.org\/(?:node|way|relation)\/\d+)$/i.test(
            openBetaUrl,
          )
        ) {
          return `${key}: invalid source page`;
        }
        if (
          auditCode !== 0 &&
          sourceTier !== 1 &&
          sourceTier !== 2 &&
          sourceTier !== 3
        ) {
          return `${key}: bad source tier`;
        }
        if (
          sourceTier === 3 &&
          !/^https:\/\/(?:openbeta\.io\/area\/|www\.mountainproject\.com\/area\/)/i.test(
            String(openBetaUrl),
          )
        ) {
          return `${key}: tier 3 without a climbing area page`;
        }
        if (
          sourceTier === 2 &&
          !/^https:\/\/(?:www\.)?openstreetmap\.org\/(?:node|way|relation)\/\d+$/i.test(
            String(openBetaUrl),
          )
        ) {
          return `${key}: tier 2 without an OSM element page`;
        }
        if (
          sourceTier === 1 &&
          /openstreetmap\.org\//i.test(String(openBetaUrl))
        ) {
          return `${key}: tier 1 with only an OSM page`;
        }
        /* Every synthetic-key row carries its exact OpenBeta area page; every
           numeric row builds a Mountain Project URL. A published row with
           neither has no citation the reader can open. */
        /* A blocked row is kept for the audit only, so it may have no page.
           Every published synthetic-key row must carry one. */
        if (
          auditCode !== 0 &&
          /^ob[0-9a-f]{12}$/.test(key) &&
          typeof openBetaUrl !== "string"
        ) {
          return `${key}: missing OpenBeta page`;
        }
        if (
          auditCode !== 0 &&
          !/^\d+$/.test(key) &&
          !verifiedArticle &&
          !openBetaUrl
        ) {
          return `${key}: published without a source page`;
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
    expect(published.filter((row) => row[7] === null)).toHaveLength(
      CLIMBING_SPOTS_META.roots,
    );
    expect(published.filter((row) => row[3].trim()).length).toBe(
      CLIMBING_SPOTS_META.withRegion,
    );

    const coordinates = { mapped: 0, coarse: 0, missing: 0 };
    for (const row of published) {
      coordinates[coordinateQualityOf(row[4], row[5])] += 1;
    }
    expect(coordinates.mapped).toBe(CLIMBING_SPOTS_META.mappedCoordinates);
    expect(coordinates.coarse).toBe(CLIMBING_SPOTS_META.coarseCoordinates);
    expect(coordinates.missing).toBe(CLIMBING_SPOTS_META.missingCoordinates);
    expect(
      coordinates.mapped + coordinates.coarse + coordinates.missing,
    ).toBe(CLIMBING_SPOTS_META.count);

    /* The audit fixes replaced 33 whole-degree map points and left 80 coarse
       source rows (79 after batch 282, plus one new coarse row); the page
       relies on this count. */
    expect(coordinates.coarse).toBe(80);
    expect(coordinates.missing).toBeLessThan(10);
  });

  it("classifies a source coordinate without inventing precision", () => {
    expect(coordinateQualityOf(48.5, -115.25)).toBe("mapped");
    expect(coordinateQualityOf(54, -2)).toBe("coarse");
    expect(coordinateQualityOf(0, 0)).toBe("missing");
    expect(coordinateQualityOf(null, 10)).toBe("missing");
    expect(coordinateQualityOf(10, Number.NaN)).toBe("missing");
  });

  it("ranks a verified row above an OSM-only row without dropping it", () => {
    const verifiedRow = {
      name: "A",
      doabilityVerified: true,
      disciplines: [{ count: 3 }],
    };
    const osmRow = {
      name: "B",
      doabilityVerified: false,
      disciplines: [{ count: 2 }],
    };
    const otherOsmRow = {
      name: "C",
      doabilityVerified: false,
      disciplines: [{ count: 1 }],
    };
    /* A source row with no climbing type ranks below a row that states one,
       and it is still listed. */
    const unknownTypeRow = {
      name: "D",
      doabilityVerified: false,
      disciplines: [],
    };

    /* A row with no live verdict shows the OSM-only badge; a tier-3 parent
       keeps its own "Source only" badge instead. */
    expect(showsOsmOnlyBadge({ doabilityVerified: false, sourceTier: 1 })).toBe(
      true,
    );
    expect(showsOsmOnlyBadge({ doabilityVerified: false, sourceTier: 2 })).toBe(
      true,
    );
    expect(showsOsmOnlyBadge({ doabilityVerified: false, sourceTier: 3 })).toBe(
      false,
    );
    expect(showsOsmOnlyBadge({ doabilityVerified: true, sourceTier: 1 })).toBe(
      false,
    );

    expect(spotEvidenceOf(verifiedRow)).toBe("verified");
    expect(spotEvidenceOf(osmRow)).toBe("osm");
    expect(
      rankSpotsByEvidence([osmRow, verifiedRow]).map((spot) => spot.name),
    ).toEqual(["A", "B"]);
    /* Equal evidence keeps the order it came in, and no row is removed. */
    expect(
      rankSpotsByEvidence([osmRow, otherOsmRow]).map((spot) => spot.name),
    ).toEqual(["B", "C"]);
    expect(
      rankSpotsByEvidence([osmRow, otherOsmRow, verifiedRow]),
    ).toHaveLength(3);
    expect(
      rankSpotsByEvidence([unknownTypeRow, osmRow, verifiedRow]).map(
        (spot) => spot.name,
      ),
    ).toEqual(["A", "B", "D"]);
    expect(hasUnknownClimbingType(unknownTypeRow)).toBe(true);
    expect(hasUnknownClimbingType(osmRow)).toBe(false);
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
    /* Minimal article fix: only a trailing ", The" moves to the front. */
    expect(cleanSourceName("Palisades, The")).toBe("The Palisades");
    expect(cleanSourceName("Buttermilks, The")).toBe("The Buttermilks");
    expect(cleanSourceName("Gnome Boulder, the")).toBe("The Gnome Boulder");
    expect(cleanSourceName("Buzetski kanjon, Befana")).toBe(
      "Buzetski kanjon, Befana",
    );
    expect(cleanSourceName("Fünf Gipfel, Nordwestturm")).toBe(
      "Fünf Gipfel, Nordwestturm",
    );
    expect(countryName("USA")).toBe("United States");
    expect(countryName("Lao People's Democratic Republic")).toBe("Laos");
    expect(countryName("Wales")).toBe("Wales");
  });

  it("counts the direct Mountain Project links the page advertises", () => {
    const linked = published.filter((row) => /^\d+$/.test(row[1]));
    expect(linked).toHaveLength(CLIMBING_SPOTS_META.mountainProjectLinked);
    expect(linked.length).toBeGreaterThan(25_000);
  });

  it("has one point per crag: merged rows stay folded into their parent", () => {
    const merges = JSON.parse(
      readFileSync(
        path.join(process.cwd(), "reports", "climbing", "merges.json"),
        "utf8",
      ),
    ) as {
      counts: { merged: number; byRule: Record<string, number> };
      rows: { key: string; targetKey: string; rule: string }[];
    };
    expect(merges.counts.merged).toBe(merges.rows.length);
    expect(merges.counts.merged).toBeGreaterThan(1_000);
    const byKey = new Map(rows.map((row) => [row[1], row]));
    const problems: string[] = [];
    for (const entry of merges.rows) {
      if (byKey.has(entry.key)) problems.push(`${entry.key}: merged row is still a point`);
      if (!byKey.has(entry.targetKey)) {
        problems.push(`${entry.key}: merge target is missing`);
      }
      if (problems.length >= 5) break;
    }
    /* A boulder row is a problem, not the crag; none within the 2 km merge
       radius may sit beside a published parent. */
    const metres = (left: RawSpot, right: RawSpot) => {
      const rad = Math.PI / 180;
      const dLat = ((right[4] ?? 0) - (left[4] ?? 0)) * rad;
      const dLon = ((right[5] ?? 0) - (left[5] ?? 0)) * rad;
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((left[4] ?? 0) * rad) *
          Math.cos((right[4] ?? 0) * rad) *
          Math.sin(dLon / 2) ** 2;
      return 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, h)));
    };
    for (const row of published) {
      /* A section keeps its page but has no map point, so it is not a point
         beside its parent. */
      if (row[6] !== "b" || row[17] === 0) continue;
      const parent = byKey.get(row[7] ?? "");
      if (parent && metres(row, parent) <= 2_000) {
        problems.push(`${row[1]}: a boulder row is still its own point`);
        break;
      }
    }
    expect(problems).toEqual([]);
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
    const withDisciplines = published.filter((row) => row[9].length);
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
    const uuidRow = rows.find(
      (row) => /^ob/.test(row[1]) && row[14] === 1,
    );
    expect(uuidRow?.[13]).toMatch(
      /^https:\/\/openbeta\.io\/area\/[0-9a-f-]{36}$/,
    );
    /* A tier-2 row has no guidebook page by definition; its citation is the
       OpenStreetMap element it came from. */
    const osmRow = rows.find((row) => row[14] === 2 && /^ob/.test(row[1]));
    expect(osmRow?.[13]).toMatch(
      /^https:\/\/(?:www\.)?openstreetmap\.org\/(?:node|way|relation)\/\d+$/,
    );
  });

  it("keeps the link derived from the source name when the label moves the article", () => {
    expect(cleanSourceName("Palisades, The")).toBe("The Palisades");
    /* The path still comes from the source name, so an old link to
       "palisades-the-…" keeps working after the display fix. */
    expect(climbingSpotSlug("Palisades, The", "obd440e0c68a70")).toBe(
      "palisades-the-obd440e0c68a70",
    );
    expect(climbingSpotKeyFromSlug("palisades-the-obd440e0c68a70")).toBe(
      "obd440e0c68a70",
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

    for (const row of published) {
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

  it("publishes verified, recorded and source-only evidence distinctly", () => {
    expect(verified).toHaveLength(CLIMBING_SPOTS_META.verified);
    expect(verified.length).toBeGreaterThan(400);
    expect(published.filter((row) => row[12] === 1)).toHaveLength(
      CLIMBING_SPOTS_META.recorded,
    );
    expect(rows.filter((row) => row[10] === 3)).toHaveLength(
      CLIMBING_SPOTS_META.sourceOnly,
    );
    expect(rows.filter((row) => row[10] === 1)).toHaveLength(
      CLIMBING_SPOTS_META.recorded +
        CLIMBING_SPOTS_META.activityContainers -
        CLIMBING_SPOTS_META.verified,
    );

    const snapshot = JSON.parse(
      readFileSync(
        path.join(process.cwd(), "data", "climbing-verification.json"),
        "utf8",
      ),
    ) as {
      records: Record<string, { article: string; qid: string }>;
      counts: {
        published: number;
        verified: number;
        recorded: number;
        activityContainers: number;
        sourceOnly: number;
      };
    };
    expect(Object.keys(snapshot.records)).toHaveLength(
      CLIMBING_SPOTS_META.verificationIdentities,
    );
    expect(
      CLIMBING_SPOTS_META.verificationIdentities -
        CLIMBING_SPOTS_META.verified,
    ).toBe(CLIMBING_SPOTS_META.verifiedDuplicateSuppressed);
    expect(snapshot.counts).toMatchObject({
      published: CLIMBING_SPOTS_META.count,
      verified: CLIMBING_SPOTS_META.verified,
      recorded: CLIMBING_SPOTS_META.recorded,
      activityContainers: CLIMBING_SPOTS_META.activityContainers,
      sourceOnly: CLIMBING_SPOTS_META.sourceOnly,
    });

    const admission = JSON.parse(
      readFileSync(
        path.join(process.cwd(), "data", "climbing-audit-report.json"),
        "utf8",
      ),
    ) as {
      admission: {
        checked: number;
        published: number;
        blocked: number;
        facilityOrTourPublished: number;
        knownClosureOrNoAccessPublished: number;
        activityUnresolved: number;
      };
    };
    expect(admission.admission.checked).toBe(CLIMBING_SPOTS_META.sourceCount);
    expect(admission.admission.published).toBe(CLIMBING_SPOTS_META.count);
    expect(admission.admission.blocked).toBe(CLIMBING_SPOTS_META.suppressed);
    expect(admission.admission.facilityOrTourPublished).toBe(0);
    expect(admission.admission.knownClosureOrNoAccessPublished).toBe(0);
    expect(admission.admission.activityUnresolved).toBe(
      CLIMBING_SPOTS_META.activityUnresolved,
    );

    const byKey = new Map(rows.map((row) => [row[1], row]));
    const suppressedVerified = [];
    for (const [key, record] of Object.entries(snapshot.records)) {
      const row = byKey.get(key);
      expect(row, key).toBeDefined();
      if (row?.[10] === 0) {
        /* A verified identity can be the duplicate copy of another verified
           row; it stays in the snapshot for audit but is not published twice. */
        suppressedVerified.push(key);
        continue;
      }
      expect(row?.[10], key).toBe(2);
      expect(row?.[11], key).toBe(record.article);
      expect(coordinateQualityOf(row?.[4] ?? null, row?.[5] ?? null)).toBe(
        "mapped",
      );
    }
    expect(suppressedVerified).toHaveLength(
      CLIMBING_SPOTS_META.verifiedDuplicateSuppressed,
    );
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

  it("strips a letter sector label from the display name only", () => {
    expect(cleanSourceName("B. Yosemite Crack Zone")).toBe("Yosemite Crack Zone");
    expect(cleanSourceName("A. 1st Roadside Pullout")).toBe(
      "1st Roadside Pullout",
    );
    expect(cleanSourceName("Yosemite Valley")).toBe("Yosemite Valley");
    /* The slug still comes from the raw source name, so the URL is unchanged. */
    expect(climbingSpotSlug("B. Yosemite Crack Zone", "105827948")).toBe(
      "b-yosemite-crack-zone-105827948",
    );
  });

  it("ranks a parent area above its sectors in search results", () => {
    const make = (
      key: string,
      name: string,
      parentKey: string | null,
      sectorLabel: boolean,
      doabilityVerified: boolean,
    ) =>
      ({
        key,
        name,
        parentKey,
        sectorLabel,
        doabilityVerified,
      }) as ClimbingSpot;

    const valley = make("valley", "Yosemite Valley", null, false, false);
    const bouldering = make(
      "bouldering",
      "Yosemite Valley Bouldering",
      "valley",
      false,
      true,
    );
    const sector = make(
      "sector",
      "Yosemite Crack Zone",
      "other-crag",
      true,
      true,
    );

    expect(rankSpotsForSearch([sector, bouldering, valley]).map((s) => s.key)).toEqual(
      ["valley", "bouldering", "sector"],
    );
    /* Browsing keeps the evidence ranking. */
    expect(rankSpotsByEvidence([valley, bouldering]).map((s) => s.key)).toEqual([
      "bouldering",
      "valley",
    ]);
  });

  it("counts one map point per country row", () => {
    const rows = [
      { country: "United States", mapPoint: true },
      { country: "United States", mapPoint: true },
      { country: "Germany", mapPoint: true },
      /* A section keeps its page but is not a country's map point. */
      { country: "Germany", mapPoint: false },
    ];
    expect(countSpotsByCountry(rows)).toEqual([
      ["United States", 2],
      ["Germany", 1],
    ]);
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
