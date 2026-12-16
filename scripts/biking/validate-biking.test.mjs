import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateBiking } from "./validate-biking.mjs";

/**
 * The biking gate has to fail for the reasons it claims, not only pass on the
 * data we happen to ship. Each case below breaks the committed catalogue in one
 * way and names the check that must catch it.
 */

let cached;

function load() {
  if (cached) return cached;
  const root = process.cwd();
  const catalog = JSON.parse(
    readFileSync(path.join(root, "data/biking/trails.json"), "utf8"),
  );
  const meta = JSON.parse(readFileSync(path.join(root, "data/biking/meta.json"), "utf8"));
  const geometry = {};
  const directory = path.join(root, "data/biking/geometry");
  for (const name of readdirSync(directory).filter((file) => file.endsWith(".json"))) {
    const shard = JSON.parse(readFileSync(path.join(directory, name), "utf8"));
    geometry[shard.regionId ?? path.basename(name, ".json")] = shard;
  }
  cached = { catalog, meta, geometry };
  return cached;
}

function cloneTrail(trail) {
  return {
    ...trail,
    activities: [...(trail.activities ?? [])],
    difficulty: trail.difficulty
      ? { ...trail.difficulty, values: [...(trail.difficulty.values ?? [])] }
      : trail.difficulty,
    start: trail.start ? { ...trail.start } : trail.start,
    source: { ...trail.source },
    accessSource: trail.accessSource ? { ...trail.accessSource } : trail.accessSource,
  };
}

function cloneCatalog(catalog, index = 0) {
  return {
    ...catalog,
    trails: catalog.trails.map((trail, position) =>
      position === index ? cloneTrail(trail) : trail,
    ),
  };
}

function cloneGeometry(geometry, regionId) {
  return {
    ...geometry,
    [regionId]: {
      ...geometry[regionId],
      lines: { ...geometry[regionId].lines },
    },
  };
}

function failedNames(result) {
  return result.checks.filter((check) => !check.ok).map((check) => check.name);
}

describe("validateBiking", () => {
  it("passes the catalogue we publish", () => {
    const { catalog, meta, geometry } = load();
    const result = validateBiking(catalog, meta, geometry);
    expect(failedNames(result)).toEqual([]);
    expect(result.published).toBeGreaterThanOrEqual(100);
    expect(result.published).toBe(meta.published);
  }, 120_000);

  it("fails a record with a missing required field", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    delete broken.trails[0].accessNote;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every record carries its required fields",
    );
  }, 120_000);

  it("fails a trail with no line", () => {
    const { catalog, meta, geometry } = load();
    const first = catalog.trails[0];
    const broken = cloneGeometry(geometry, first.regionId);
    delete broken[first.regionId].lines[first.id];
    expect(failedNames(validateBiking(catalog, meta, broken))).toContain(
      "every trail has a line of at least two points",
    );
  }, 120_000);

  it("fails a line with one point", () => {
    const { catalog, meta, geometry } = load();
    const first = catalog.trails[0];
    const broken = cloneGeometry(geometry, first.regionId);
    broken[first.regionId].lines[first.id] = broken[first.regionId].lines[first.id].slice(0, 1);
    expect(failedNames(validateBiking(catalog, meta, broken))).toContain(
      "every trail has a line of at least two points",
    );
  }, 120_000);

  it("fails a length that does not match its line", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    broken.trails[0].lengthKm = broken.trails[0].lengthKm * 3 + 5;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every published length matches its line",
    );
  }, 120_000);

  it("fails a start point that is not the first point of the line", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    broken.trails[0].start = {
      lat: broken.trails[0].start.lat + 0.01,
      lon: broken.trails[0].start.lon,
    };
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every start point is the first point of its line",
    );
  }, 120_000);

  it("fails a trail with no source licence", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    broken.trails[0].source.licence = "";
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every record carries its required fields",
    );
  }, 120_000);

  it("fails a source that does not allow reuse", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    broken.trails[0].sourceId = "mtbproject";
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every record uses a source whose licence allows reuse",
    );
  }, 120_000);

  it("fails a trail with no access evidence", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    delete broken.trails[0].statusBasis;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every trail states where its access status comes from",
    );
  }, 120_000);

  it("fails a whole riding area passed off as a trail", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    broken.trails[0].name = broken.trails[0].parentArea;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "no region or whole area is passed off as a trail",
    );
  }, 120_000);

  it("fails a duplicate trail", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    const copy = structuredClone(broken.trails[0]);
    copy.id = `${copy.id}-copy`;
    copy.slug = `${copy.slug}-copy`;
    broken.trails.push(copy);
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "no trail is recorded twice in one region",
    );
  }, 120_000);

  it("fails a gravel record in a mountain-biking-only piece", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    broken.trails[0].activities = ["gravel-cycling"];
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "this piece publishes mountain biking only",
    );
  }, 120_000);

  it("fails a map-data-only trail that claims a status", () => {
    const { catalog, meta, geometry } = load();
    const mapOnlyIndex = catalog.trails.findIndex((trail) => trail.accessKind === "map-only");
    const broken = cloneCatalog(catalog, mapOnlyIndex);
    const mapOnly = broken.trails[mapOnlyIndex];
    expect(mapOnly).toBeTruthy();
    mapOnly.status = "open";
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "a map-data-only trail claims no status and cites OpenStreetMap",
    );
  }, 120_000);

  it("fails official access without a land-manager page", () => {
    const { catalog, meta, geometry } = load();
    const officialIndex = catalog.trails.findIndex((trail) => trail.accessKind === "official");
    const broken = cloneCatalog(catalog, officialIndex);
    const official = broken.trails[officialIndex];
    expect(official).toBeTruthy();
    official.accessSource = {
      name: "OpenStreetMap",
      url: broken.sources.osm.url,
      tier: 2,
      licence: "ODbL-1.0",
      retrieved: "2026-12-14",
    };
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "a trail with official access cites a land-manager page",
    );
  }, 120_000);

  it("fails map-data-only trails ranked above a verified trail", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    const last = broken.trails.pop();
    broken.trails.unshift(last);
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "a trail with official access ranks above map-data-only trails",
    );
  }, 120_000);

  it("fails the same name published twice at the same point", () => {
    const { catalog, meta, geometry } = load();
    const broken = cloneCatalog(catalog);
    const copy = structuredClone(broken.trails[0]);
    copy.id = `${copy.id}-copy`;
    copy.slug = `${copy.slug}-copy`;
    broken.trails.push(copy);
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "no trail publishes twice at the same point",
    );
  }, 120_000);

  it("fails a crawl ledger whose counts do not match its entries", () => {
    const { catalog, meta, geometry } = load();
    const ledger = {
      counts: { done: 3, failed: 0, queued: 0, trails: 9, official: 0, mapOnly: 0, withheld: 0 },
      queued: [],
      failed: [],
      done: [
        { id: "a", trails: 1, official: 0, mapOnly: 1, withheld: 0 },
        { id: "b", trails: 1, official: 0, mapOnly: 1, withheld: 0 },
      ],
    };
    expect(failedNames(validateBiking(catalog, meta, geometry, ledger))).toContain(
      "the crawl ledger counts match its entries",
    );
  }, 120_000);

  it("fails counts that do not describe the records", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(meta);
    broken.published += 1;
    expect(failedNames(validateBiking(catalog, broken, geometry))).toContain(
      "the published count is the number of trail records",
    );
  }, 120_000);
});
