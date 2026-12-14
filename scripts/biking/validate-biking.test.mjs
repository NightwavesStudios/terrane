import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateBiking } from "./validate-biking.mjs";

/**
 * The biking gate has to fail for the reasons it claims, not only pass on the
 * data we happen to ship. Each case below breaks the committed catalogue in one
 * way and names the check that must catch it.
 */

function load() {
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
  return { catalog, meta, geometry };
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
  });

  it("fails a record with a missing required field", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    delete broken.trails[0].accessNote;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every record carries its required fields",
    );
  });

  it("fails a trail with no line", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(geometry);
    const first = catalog.trails[0];
    delete broken[first.regionId].lines[first.id];
    expect(failedNames(validateBiking(catalog, meta, broken))).toContain(
      "every trail has a line of at least two points",
    );
  });

  it("fails a line with one point", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(geometry);
    const first = catalog.trails[0];
    broken[first.regionId].lines[first.id] = broken[first.regionId].lines[first.id].slice(0, 1);
    expect(failedNames(validateBiking(catalog, meta, broken))).toContain(
      "every trail has a line of at least two points",
    );
  });

  it("fails a length that does not match its line", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    broken.trails[0].lengthKm = broken.trails[0].lengthKm * 3 + 5;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every published length matches its line",
    );
  });

  it("fails a start point that is not the first point of the line", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    broken.trails[0].start = {
      lat: broken.trails[0].start.lat + 0.01,
      lon: broken.trails[0].start.lon,
    };
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every start point is the first point of its line",
    );
  });

  it("fails a trail with no source licence", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    broken.trails[0].source.licence = "";
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every record carries its required fields",
    );
  });

  it("fails a source that does not allow reuse", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    broken.trails[0].sourceId = "mtbproject";
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every record uses a source whose licence allows reuse",
    );
  });

  it("fails a trail with no access evidence", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    delete broken.trails[0].statusBasis;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "every trail states where its access status comes from",
    );
  });

  it("fails a whole riding area passed off as a trail", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    broken.trails[0].name = broken.trails[0].parentArea;
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "no region or whole area is passed off as a trail",
    );
  });

  it("fails a duplicate trail", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    const copy = structuredClone(broken.trails[0]);
    copy.id = `${copy.id}-copy`;
    copy.slug = `${copy.slug}-copy`;
    broken.trails.push(copy);
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "no trail is recorded twice in one region",
    );
  });

  it("fails a gravel record in a mountain-biking-only piece", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(catalog);
    broken.trails[0].activities = ["gravel-cycling"];
    expect(failedNames(validateBiking(broken, meta, geometry))).toContain(
      "this piece publishes mountain biking only",
    );
  });

  it("fails counts that do not describe the records", () => {
    const { catalog, meta, geometry } = load();
    const broken = structuredClone(meta);
    broken.published += 1;
    expect(failedNames(validateBiking(catalog, broken, geometry))).toContain(
      "the published count is the number of trail records",
    );
  });
});
