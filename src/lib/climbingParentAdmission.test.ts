import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  admitParentRows,
  nameTokenKey,
  PARENT_SOURCE_TIER,
} from "../../scripts/lib/climbing-parent-admission.mjs";

/**
 * Parent admission: a crag whose sections ship must have a point of its own.
 *
 * The synthetic cases fix the rule. The last test pins three real families in
 * the committed catalogue: The Palisades near Atlanta and two other crag groups
 * whose parent row the access gate used to hide.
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
];

function row(overrides: Partial<Record<number, unknown>>, index: number): Row {
  const base: Row = [
    `Place ${index}`,
    `ob0000000000${index.toString().padStart(2, "0")}`,
    "United States of America",
    "Georgia",
    33.89 + index * 0.001,
    -84.44,
    "c",
    null,
    [],
    [],
    1,
    null,
    1,
    "https://openbeta.io/area/00000000-0000-0000-0000-000000000000",
    1,
    null,
    null,
  ];
  for (const [key, value] of Object.entries(overrides)) {
    base[Number(key)] = value as never;
  }
  return base;
}

function family(
  parent: Row,
  children: Row[],
  options: { shown?: string[]; directory?: unknown[][]; sitemap?: [string, string][] } = {},
) {
  const rows = [parent, ...children];
  for (const child of children) child[7] = parent[1];
  return admitParentRows({
    rows,
    shownKeys: new Set(options.shown ?? children.map((child) => child[1])),
    directory: options.directory ?? [],
    sitemap: options.sitemap ?? [],
  });
}

describe("parent admission", () => {
  it("admits a hidden parent and attaches no id when the directory name is ambiguous", () => {
    const parent = row({ 0: "Palisades, The", 6: "a" }, 1);
    const a = row({ 15: "116848505" }, 2);
    const b = row({ 15: "118132288" }, 3);
    const result = family(parent, [a, b], {
      /* Two Mountain Project areas are called The Palisades: Georgia and the
         Bay Area. Attaching either id would be a guess. */
      sitemap: [
        ["107134105", "the-palisades"],
        ["123911131", "the-palisades"],
      ],
    });
    expect(result.counts.admitted).toBe(1);
    expect(parent[14]).toBe(PARENT_SOURCE_TIER);
    expect(parent[15]).toBeNull();
    expect(result.admitted[0].evidence).toBe(
      "own source (ambiguous directory name)",
    );
    expect(result.ambiguous[0].candidates).toEqual(["107134105", "123911131"]);
  });

  it("attaches the id and area type from the mirrored directory", () => {
    const parent = row({ 0: "Chopping Block", 4: 44.1, 5: -73.5, 6: "a" }, 4);
    const a = row({ 15: "105714430" }, 5);
    const b = row({ 15: "105714431" }, 6);
    const result = family(parent, [a, b], {
      directory: [
        ["105714429", "Chopping Block", 44.1005, -73.5005, "area", "United States of America"],
      ],
    });
    expect(parent[15]).toBe("105714429");
    expect(parent[16]).toBe("area");
    expect(result.counts.directoryName).toBe(1);
  });

  it("attaches an id from a unique sitemap name but never invents styles", () => {
    const parent = row({ 0: "Middle Earth", 6: "a", 9: [["ice", 7]] }, 7);
    const a = row({ 15: "111257317" }, 8);
    const b = row({ 15: "111257318" }, 9);
    const result = family(parent, [a, b], {
      sitemap: [["111257316", "middle-earth"]],
    });
    expect(parent[15]).toBe("111257316");
    expect(parent[9]).toEqual([["ice", 7]]);
    expect(result.counts.sitemapUnique).toBe(1);
  });

  it("admits a crag with one shipped section and keeps a childless crag hidden", () => {
    const parent = row({ 0: "Lonely Crag", 6: "a" }, 10);
    const only = row({ 15: "105000001" }, 11);
    const result = family(parent, [only]);
    expect(result.counts.admitted).toBe(1);
    expect(parent[14]).toBe(PARENT_SOURCE_TIER);

    const empty = row({ 0: "No Sections", 6: "a" }, 12);
    const second = family(empty, [], { shown: [] });
    expect(second.counts.admitted).toBe(0);
    expect(empty[14]).toBe(1);
  });

  it("normalizes word order, so Palisades, The equals The Palisades", () => {
    expect(nameTokenKey("Palisades, The")).toBe(nameTokenKey("the-palisades"));
    expect(nameTokenKey("Palisades, The")).toBe("palisades the");
  });
});

describe("committed crag-plus-sections families", () => {
  const shards: Row[] = Array.from({ length: 32 }, (_, bucket) =>
    JSON.parse(
      readFileSync(
        path.join(process.cwd(), "data", "climbing-spots", `${bucket}.json`),
        "utf8",
      ),
    ),
  ).flat();
  const byKey = new Map(shards.map((entry) => [String(entry[1]), entry]));

  for (const [name, key] of [
    ["Palisades, The", "obd440e0c68a70"],
    ["Chopping Block", "obe523d4f2d47a"],
    ["Middle Earth", "obe15058900754"],
  ] as const) {
    it(`${name} is the admitted point of its sections`, () => {
      const parent = byKey.get(key);
      expect(parent, `${name} ${key}`).toBeTruthy();
      expect(parent![14]).toBe(PARENT_SOURCE_TIER);
      const children = shards.filter(
        (entry) => entry[10] !== 0 && String(entry[7]) === key,
      );
      expect(children.length).toBeGreaterThanOrEqual(2);
      /* The parent keeps its own name and point; the sections keep theirs. */
      expect(parent![0]).toBe(name);
      expect(Number.isFinite(parent![4])).toBe(true);
      expect(parent![9].length).toBeGreaterThan(0);
    });
  }
});
