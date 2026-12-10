import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cragOf, foldHierarchy, regionKeys } from "../../scripts/lib/climbing-hierarchy.mjs";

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
    expect(crag?.[0]).toBe("Palisades, The");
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
