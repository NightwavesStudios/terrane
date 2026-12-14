import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  cragOf,
  foldHierarchy,
  isLandManagerName,
  regionKeys,
} from "../../scripts/lib/climbing-hierarchy.mjs";

/**
 * One map point per crag, from the hierarchy edge.
 *
 * The Palisades case is pinned exactly as the source reads it:
 * United States › Georgia › Metro-Atlanta Area › Palisades, The › Trump's Wall Area.
 * Georgia is a state, Metro-Atlanta Area is a region, Palisades, The is the
 * crag, and Trump's Wall Area is a section with no map point of its own.
 */

type Row = [
  name: string,
  key: string,
  country: string,
  region: string,
  lat: number | null,
  lon: number | null,
  kind: string,
  parentKey: string | null,
  childBuckets: number[],
  styles: [string, number][],
  auditCode: number,
  article: string | null,
  recorded: number,
  sourceUrl: string | null,
  sourceTier: number | null,
  mpId: string | null,
  mpAreaType: string | null,
  mapPoint: 0 | 1 | null,
];

function row(
  name: string,
  key: string,
  parentKey: string | null,
  region: string,
  styles: [string, number][] = [],
): Row {
  return [
    name,
    key,
    "United States of America",
    region,
    null,
    null,
    "a",
    parentKey,
    [],
    styles,
    1,
    null,
    1,
    "https://openbeta.io/area/00000000-0000-0000-0000-000000000000",
    1,
    null,
    null,
    null,
  ];
}

describe("hierarchy fold", () => {
  it("leaves every crag under a country container with its own pin", () => {
    /* A directory country or region row is a container: it never holds a map
       point, and its crags keep theirs. Scotland is level 2 under the United
       Kingdom, so the source marks it as a container. */
    const container = (
      name: string,
      key: string,
      parentKey: string | null,
      areaType: string,
      styles: [string, number][] = [],
    ): Row => {
      const entry = row(name, key, parentKey, "United Kingdom", styles);
      entry[2] = "United Kingdom";
      entry[16] = areaType;
      return entry;
    };
    const rows = [
      container("United Kingdom", "106000001", null, "region"),
      container("Scotland", "106000002", "106000001", "region"),
      container("Glen Crag", "106000003", "106000002", "crag", [
        ["sport", 12],
      ]),
      container("Sea Cliff", "106000004", "106000002", "crag", [
        ["trad", 8],
      ]),
    ];
    const result = foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(byKey.get("106000001")![17]).toBe(0);
    expect(byKey.get("106000002")![17]).toBe(0);
    expect(byKey.get("106000003")![17]).toBe(1);
    expect(byKey.get("106000004")![17]).toBe(1);
    expect(byKey.get("106000003")![9]).toEqual([["sport", 12]]);
    expect(byKey.get("106000004")![9]).toEqual([["trad", 8]]);
    expect(result.counts.mapPoints).toBe(2);
  });

  it("keeps a level 3 grouping off the map and a crag with sectors on it", () => {
    /* Yorkshire is a grouping: its point is a centre, not a crag. The crag
       below it keeps its pin, and its two sectors stay sections. */
    const container = (
      name: string,
      key: string,
      parentKey: string | null,
      areaType: string,
      styles: [string, number][] = [],
    ): Row => {
      const entry = row(name, key, parentKey, "International › Europe › United Kingdom", styles);
      entry[2] = "United Kingdom";
      entry[16] = areaType;
      return entry;
    };
    const rows = [
      container("United Kingdom", "106000001", null, "region"),
      container("Yorkshire", "106000002", "106000001", "region"),
      container("Almscliff", "106000003", "106000002", "crag", [
        ["bouldering", 40],
      ]),
      container("North Wall", "106000004", "106000003", "crag", [
        ["bouldering", 9],
      ]),
      container("South Wall", "106000005", "106000003", "crag", [
        ["bouldering", 7],
      ]),
    ];
    foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(byKey.get("106000002")![17]).toBe(0);
    expect(byKey.get("106000003")![17]).toBe(1);
    expect(byKey.get("106000004")![17]).toBe(0);
    expect(byKey.get("106000005")![17]).toBe(0);
    /* The crag keeps its own style and gains its sectors' styles. */
    expect(byKey.get("106000003")![9]).toEqual([["bouldering", 56]]);
  });

  it("folds the Palisades sections into one crag point", () => {
    const rows = [
      row("Georgia", "ob000000000001", null, "Georgia"),
      row("Metro-Atlanta Area", "ob000000000002", "ob000000000001", "Georgia"),
      row("Palisades, The", "ob000000000003", "ob000000000002", "Georgia", [
        ["bouldering", 100],
      ]),
      row("Trump's Wall Area", "ob000000000004", "ob000000000003", "Georgia", [
        ["bouldering", 6],
        ["tr", 6],
      ]),
      row("Bamboo Forest Area", "ob000000000005", "ob000000000003", "Georgia", [
        ["bouldering", 19],
      ]),
    ];
    const result = foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(byKey.get("ob000000000001")![17]).toBe(0);
    expect(byKey.get("ob000000000002")![17]).toBe(0);
    expect(byKey.get("ob000000000003")![17]).toBe(1);
    expect(byKey.get("ob000000000004")![17]).toBe(0);
    expect(byKey.get("ob000000000005")![17]).toBe(0);
    /* The crag keeps its own styles and gains its sections' styles. */
    expect(byKey.get("ob000000000003")![9]).toEqual([
      ["bouldering", 125],
      ["tr", 6],
    ]);
    expect(result.counts.mapPoints).toBe(1);
    expect(result.counts.sections).toBe(2);
  });

  it("walks three levels of nesting to the same crag", () => {
    const rows = [
      row("Georgia", "ob000000000011", null, "Georgia"),
      row("Metro-Atlanta Area", "ob000000000012", "ob000000000011", "Georgia"),
      row("Palisades, The", "ob000000000013", "ob000000000012", "Georgia"),
      row("North Sector", "ob000000000014", "ob000000000013", "Georgia"),
      row("Upper Wall", "ob000000000015", "ob000000000014", "Georgia", [
        ["trad", 4],
      ]),
      row("Lower Wall", "ob000000000016", "ob000000000015", "Georgia", [
        ["sport", 2],
      ]),
    ];
    const result = foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(byKey.get("ob000000000013")![17]).toBe(1);
    for (const key of ["ob000000000014", "ob000000000015", "ob000000000016"]) {
      expect(byKey.get(key)![17]).toBe(0);
    }
    expect(byKey.get("ob000000000013")![9]).toEqual([
      ["trad", 4],
      ["sport", 2],
    ]);
    expect(result.counts.mapPoints).toBe(1);
    expect(result.counts.sections).toBe(3);
  });

  it("never makes a region, state or country a climbing point", () => {
    const rows = [
      row("Georgia", "ob000000000021", null, "Georgia"),
      row("Metro-Atlanta Area", "ob000000000022", "ob000000000021", "Georgia"),
    ];
    const regions = regionKeys(rows);
    expect(regions.has("ob000000000021")).toBe(true);
    expect(regions.has("ob000000000022")).toBe(true);
    expect(cragOf(rows[1], new Map(rows.map((entry) => [entry[1], entry])), regions)).toBeNull();
  });

  it("moves the point to a crag admitted after the first fold", () => {
    const rows = [
      row("Georgia", "ob000000000031", null, "Georgia"),
      row("Metro-Atlanta Area", "ob000000000032", "ob000000000031", "Georgia"),
      row("Bob Callan Trail - Bridge Area", "ob000000000033", "ob000000000032", "Georgia"),
      row("Smyrna Wall", "ob000000000034", "ob000000000033", "Georgia"),
      row("Bridge Block", "ob000000000035", "ob000000000033", "Georgia"),
      row("Teddy's Rock", "ob000000000036", "ob000000000033", "Georgia"),
    ];
    /* These are the stale pins the bug left on the sectors. */
    for (const entry of rows.slice(3)) entry[17] = 1;
    const result = foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(byKey.get("ob000000000033")![17]).toBe(1);
    expect(byKey.get("ob000000000034")![17]).toBe(0);
    expect(byKey.get("ob000000000035")![17]).toBe(0);
    expect(byKey.get("ob000000000036")![17]).toBe(0);
    expect(result.counts.mapPoints).toBe(1);
    expect(result.counts.sections).toBe(3);
  });

  it("treats Area and Country in a climbing name as a climbing place", () => {
    const rows = [
      row("Georgia", "ob000000000041", null, "Georgia"),
      row("Metro-Atlanta Area", "ob000000000042", "ob000000000041", "Georgia"),
      row("Bob Callan Trail - Bridge Area", "ob000000000043", "ob000000000042", "Georgia"),
      row("Wine Country", "ob000000000044", "ob000000000042", "Georgia"),
    ];
    const regions = regionKeys(rows);
    expect(regions.has("ob000000000042")).toBe(true);
    expect(regions.has("ob000000000043")).toBe(false);
    expect(regions.has("ob000000000044")).toBe(false);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(cragOf(rows[2], byKey, regions)?.[1]).toBe("ob000000000043");
    expect(cragOf(rows[3], byKey, regions)?.[1]).toBe("ob000000000044");
  });

  it("folds an exact-coordinate sector into its parent", () => {
    const rows = [
      row("Georgia", "ob000000000051", null, "Georgia"),
      row("Metro-Atlanta Area", "ob000000000052", "ob000000000051", "Georgia"),
      row("Tre Cime Group", "ob000000000053", "ob000000000052", "Georgia"),
      row("Via Ferrata", "ob000000000054", "ob000000000053", "Georgia"),
    ];
    for (const entry of rows.slice(2)) {
      entry[4] = 46.6117;
      entry[5] = 12.2923;
      entry[17] = 1;
    }
    const result = foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(byKey.get("ob000000000053")![17]).toBe(1);
    expect(byKey.get("ob000000000054")![17]).toBe(0);
    expect(result.counts.mapPoints).toBe(1);
    expect(result.counts.sections).toBe(1);
  });

  it("treats a national park with children as administrative", () => {
    const rows = [
      row("California", "ob000000000071", null, "California"),
      row("Yosemite National Park", "ob000000000072", "ob000000000071", "California"),
      row("Yosemite Valley", "ob000000000073", "ob000000000072", "California"),
      row("Lower Merced River Canyon", "ob000000000074", "ob000000000073", "California"),
      row("Valley South Side", "ob000000000075", "ob000000000073", "California"),
      row("Valley North Side", "ob000000000076", "ob000000000073", "California"),
      row("Yosemite Valley Bouldering", "ob000000000077", "ob000000000073", "California"),
      row("Tuolumne Meadows", "ob000000000078", "ob000000000072", "California"),
    ];
    const result = foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(result.regions.has("ob000000000072")).toBe(true);
    expect(byKey.get("ob000000000072")![17]).toBe(0);
    expect(byKey.get("ob000000000073")![17]).toBe(1);
    for (const key of ["ob000000000074", "ob000000000075", "ob000000000076", "ob000000000077"]) {
      expect(byKey.get(key)![17]).toBe(0);
    }
    expect(byKey.get("ob000000000078")![17]).toBe(1);
    expect(result.counts.mapPoints).toBe(2);
    expect(result.counts.sections).toBe(4);
  });

  it("keeps a park nested inside a crag as a section", () => {
    const rows = [
      row("California", "ob000000000091", null, "California"),
      row("Boulder", "ob000000000092", "ob000000000091", "California"),
      row("Eldorado Canyon State Park", "ob000000000093", "ob000000000092", "California"),
      row("North Rock", "ob000000000094", "ob000000000093", "California"),
    ];
    const result = foldHierarchy(rows);
    const byKey = new Map(rows.map((entry) => [entry[1], entry]));
    expect(result.regions.has("ob000000000093")).toBe(false);
    expect(byKey.get("ob000000000092")![17]).toBe(1);
    expect(byKey.get("ob000000000093")![17]).toBe(0);
    expect(byKey.get("ob000000000094")![17]).toBe(0);
  });

  it("keeps a childless park row as a standalone crag", () => {
    const rows = [
      row("California", "ob000000000081", null, "California"),
      row("Myakka State Park Boulder", "ob000000000082", "ob000000000081", "California"),
    ];
    const result = foldHierarchy(rows);
    expect(result.regions.has("ob000000000082")).toBe(false);
    expect(rows[1][17]).toBe(1);
    expect(result.counts.mapPoints).toBe(1);
  });

  it("recognises land-manager names, not every Park or Forest word", () => {
    expect(isLandManagerName("Yosemite National Park")).toBe(true);
    expect(isLandManagerName("Joshua Tree National Park")).toBe(true);
    expect(isLandManagerName("Cloud Peak Wilderness Area")).toBe(true);
    expect(isLandManagerName("Mt. Hood National Forest")).toBe(true);
    expect(isLandManagerName("Rapidan Wildlife Management Area")).toBe(true);
    expect(isLandManagerName("Estes Park Valley")).toBe(false);
    expect(isLandManagerName("Hyde Park Boulders")).toBe(false);
    expect(isLandManagerName("Medlock Bridge Park")).toBe(false);
    expect(isLandManagerName("Wine Country")).toBe(false);
  });

  it("is idempotent with the same style base", () => {
    const rows = [
      row("Georgia", "ob000000000061", null, "Georgia"),
      row("Metro-Atlanta Area", "ob000000000062", "ob000000000061", "Georgia"),
      row("Bob Callan Trail - Bridge Area", "ob000000000063", "ob000000000062", "Georgia"),
      row("Smyrna Wall", "ob000000000064", "ob000000000063", "Georgia", [
        ["sport", 4],
      ]),
    ];
    const base = new Map<string, [string, number][]>();
    const first = foldHierarchy(rows, base);
    const firstStyles = JSON.stringify(rows.map((entry) => entry[9]));
    const second = foldHierarchy(rows, base);
    expect(second.counts).toEqual(first.counts);
    expect(JSON.stringify(rows.map((entry) => entry[9]))).toBe(firstStyles);
  });
});

describe("committed Palisades hierarchy", () => {
  const rows: Row[] = Array.from({ length: 32 }, (_, bucket) =>
    JSON.parse(
      readFileSync(
        path.join(process.cwd(), "data", "climbing-spots", `${bucket}.json`),
        "utf8",
      ),
    ),
  ).flat();
  const byKey = new Map(rows.map((entry) => [String(entry[1]), entry]));

  it("gives the Atlanta Palisades one point and no section points", () => {
    const crag = byKey.get("obd440e0c68a70");
    expect(crag?.[0]).toBe("The Palisades");
    expect(crag?.[17]).toBe(1);
    const sections = rows.filter(
      (entry) => entry[10] !== 0 && String(entry[7]) === "obd440e0c68a70",
    );
    expect(sections.length).toBeGreaterThanOrEqual(2);
    for (const section of sections) {
      expect(section[17], `${section[0]} is a section`).toBe(0);
    }
    expect(byKey.get("116848745")?.[0]).toBe("Trump's Wall Area");
    expect(byKey.get("116848745")?.[17]).toBe(0);
  });
});
