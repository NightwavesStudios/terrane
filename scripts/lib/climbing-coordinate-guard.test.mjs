import { describe, expect, it } from "vitest";
import {
  falsePins,
  isRegionalDefaultPoint,
  sourceGivesExactPoint,
  suppressRegionalDefaultPoints,
} from "./climbing-coordinate-guard.mjs";
import { foldHierarchy } from "./climbing-hierarchy.mjs";

function row({
  name = "Crag",
  key = "ob000000000001",
  parent = null,
  lat = null,
  lon = null,
  source = "https://openbeta.io/area/00000000-0000-0000-0000-000000000000",
  point = 1,
} = {}) {
  return [
    name,
    key,
    "Italy",
    "Italy",
    lat,
    lon,
    "a",
    parent,
    [],
    [["sport", 2]],
    1,
    null,
    2,
    source,
    1,
    null,
    null,
    point,
  ];
}

describe("regional-default coordinate guard", () => {
  it("recognises a whole degree and a zero decimal", () => {
    expect(isRegionalDefaultPoint(46, 8)).toBe(true);
    expect(isRegionalDefaultPoint(46.0, 8.25)).toBe(true);
    expect(isRegionalDefaultPoint(46.25, 8.0)).toBe(true);
    expect(isRegionalDefaultPoint(46.25, 8.5)).toBe(false);
    expect(isRegionalDefaultPoint(null, 8.5)).toBe(false);
  });

  it("finds published points on a regional default", () => {
    const rows = [
      row({ key: "a", lat: 46, lon: 8 }),
      row({ key: "b", lat: 46.0, lon: 8.25 }),
      row({ key: "c", lat: 46.25, lon: 8.5 }),
      row({ key: "d", lat: 46, lon: 8, point: 0 }),
    ];
    expect(falsePins(rows).map((entry) => entry[1])).toEqual(["a", "b"]);
  });

  it("keeps a point only when the source and both numbers match the allowlist", () => {
    const source = "https://example.test/area/1";
    const entry = row({ key: "a", lat: 46, lon: 8, source });
    const allowlist = { a: { source, lat: 46, lon: 8 } };
    expect(sourceGivesExactPoint(entry, allowlist)).toBe(true);
    expect(falsePins([entry], allowlist)).toHaveLength(0);
    expect(
      falsePins([entry], { a: { source: "https://example.test/other", lat: 46, lon: 8 } }),
    ).toHaveLength(1);
    expect(falsePins([entry], { a: { source, lat: 46, lon: 9 } })).toHaveLength(1);
  });

  it("suppresses the point but keeps the row published", () => {
    const bad = row({ key: "a", lat: 46, lon: 8 });
    const good = row({ key: "b", lat: 46.25, lon: 8.5 });
    const suppressed = suppressRegionalDefaultPoints([bad, good]);
    expect(suppressed.map((entry) => entry[1])).toEqual(["a"]);
    expect(bad[17]).toBe(0);
    expect(bad[10]).toBe(1);
    expect(good[17]).toBe(1);
  });

  it("folds a crag with a regional default to no point", () => {
    const rows = [
      row({ name: "Italy", key: "root", lat: 42, lon: 12, point: 0 }),
      row({ name: "Crag", key: "crag", parent: "root", lat: 46, lon: 8 }),
      row({ name: "Sector", key: "sector", parent: "crag", lat: 46, lon: 8, point: 0 }),
    ];
    const result = foldHierarchy(rows);
    expect(rows[1][17]).toBe(0);
    expect(rows[2][17]).toBe(0);
    expect(result.suppressed.map((entry) => entry.key)).toEqual(["crag"]);
    expect(result.counts.mapPoints).toBe(0);
    expect(result.counts.suppressedRegionalDefaults).toBe(1);
  });

  it("keeps an allowlisted source-exact point through the fold", () => {
    const rows = [
      row({ name: "Italy", key: "root", lat: 42, lon: 12, point: 0 }),
      row({ name: "Crag", key: "crag", parent: "root", lat: 46, lon: 8 }),
    ];
    const result = foldHierarchy(rows, new Map(), {
      allowlist: {
        crag: { source: rows[1][13], lat: 46, lon: 8 },
      },
    });
    expect(rows[1][17]).toBe(1);
    expect(result.suppressed).toHaveLength(0);
    expect(result.counts.mapPoints).toBe(1);
  });
});
