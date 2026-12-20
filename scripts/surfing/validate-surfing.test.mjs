import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateSurfing } from "./validate-surfing.mjs";

/**
 * The surfing gate has to fail for the reasons it claims, not only pass on the
 * data we ship. Each case breaks the committed catalogue in one way and names
 * the check that must catch it.
 */

function load() {
  const read = (file) =>
    JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"));
  return {
    catalog: read("data/surfing/breaks.json"),
    index: read("data/surfing/index.json"),
    meta: read("data/surfing/meta.json"),
  };
}

function failedNames(result) {
  return result.checks.filter((check) => !check.ok).map((check) => check.name);
}

/* A break whose only source is map data. The catalogue also has breaks with an
   official source, and those may state a break type or an access note; these
   cases must break a map-data record to test the rule. */
function mapDataEntry(catalog) {
  const entry = catalog.breaks.find(
    (row) =>
      row.source?.tier === "map-data" &&
      (row.sources ?? []).some(
        (source) => source.id === row.source.id && source.tier === "map-data",
      ),
  );
  if (!entry) throw new Error("no map-data break in the catalogue");
  return entry;
}

describe("validateSurfing", () => {
  it("passes the catalogue we publish", () => {
    const { catalog, index, meta } = load();
    const result = validateSurfing(catalog, index, meta);
    expect(failedNames(result)).toEqual([]);
    expect(result.published).toBeGreaterThan(0);
  });

  it("fails a record with a missing required field", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    delete broken.breaks[0].region;
    expect(failedNames(validateSurfing(broken, index, meta))).toContain(
      "every record carries its required fields and a point",
    );
  });

  it("fails a record with a 0,0 point", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    broken.breaks[0].coordinates = { lat: 0, lon: 0, basis: "mapped" };
    expect(failedNames(validateSurfing(broken, index, meta))).toContain(
      "every break is one point with a stated basis",
    );
  });

  it("fails a break type claimed from map data", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    const entry = mapDataEntry(broken);
    entry.breakType = "beach";
    entry.fieldSources.breakType = entry.source.id;
    expect(failedNames(validateSurfing(broken, index, meta))).toContain(
      "every fact is stated by a named source",
    );
  });

  it("fails an access note claimed from map data", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    const entry = mapDataEntry(broken);
    entry.accessNote = "Park at the beach car park.";
    entry.fieldSources.accessNote = entry.source.id;
    expect(failedNames(validateSurfing(broken, index, meta))).toContain(
      "every fact is stated by a named source",
    );
  });

  it("fails a swell window claimed from map data", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    const entry = mapDataEntry(broken);
    entry.bestSwell = "2-3 m from the north-west";
    entry.bestTide = "mid tide";
    entry.fieldSources.bestSwell = entry.source.id;
    entry.fieldSources.bestTide = entry.source.id;
    expect(failedNames(validateSurfing(broken, index, meta))).toContain(
      "every fact is stated by a named source",
    );
  });

  it("fails a duplicate slug", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    const copy = structuredClone(broken.breaks[0]);
    copy.id = `${copy.id}-copy`;
    copy.source = { ...copy.source, id: `${copy.source.id}-copy`, url: `${copy.source.url}/copy` };
    broken.breaks.push(copy);
    expect(failedNames(validateSurfing(broken, index, meta))).toContain("slugs are unique");
  });

  it("fails the same name at the same place twice", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    const copy = structuredClone(broken.breaks[0]);
    copy.id = `${copy.id}-again`;
    copy.slug = `${copy.slug}-again`;
    copy.source = { ...copy.source, id: `${copy.source.id}-again`, url: `${copy.source.url}/again` };
    broken.breaks.push(copy);
    expect(failedNames(validateSurfing(broken, index, meta))).toContain(
      "no break is recorded twice",
    );
  });

  it("fails a source without a licence link", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(catalog);
    broken.breaks[0].sources[0].licenceUrl = "";
    expect(failedNames(validateSurfing(broken, index, meta))).toContain(
      "every source has a name, URL, licence, licence link and date",
    );
  });

  it("fails counts that do not describe the records", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(meta);
    broken.published += 1;
    expect(failedNames(validateSurfing(catalog, index, broken))).toContain(
      "the published count is the number of records",
    );
  });

  it("fails a queue ledger that does not add up", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(meta);
    broken.queue.total += 2;
    expect(failedNames(validateSurfing(catalog, index, broken))).toContain(
      "the queue ledger adds up",
    );
  });

  it("fails a meta file that drops a refused source", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(meta);
    broken.refusedSources = broken.refusedSources.filter(
      (row) => row.name !== "Stormrider",
    );
    expect(failedNames(validateSurfing(catalog, index, broken))).toContain(
      "the refused sources stay named and explained",
    );
  });

  it("fails a tested-region tally that does not match the records", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(meta);
    broken.testedRegions[0].published += 1;
    expect(failedNames(validateSurfing(catalog, index, broken))).toContain(
      "the tested-region tally matches the published count",
    );
  });

  it("fails an index that lists an unpublished break", () => {
    const { catalog, index, meta } = load();
    const broken = structuredClone(index);
    broken.breaks.push({
      slug: "not-published",
      name: "Not Published",
      country: "Portugal",
      region: "Faro",
      breakType: null,
      lat: 37,
      lon: -8,
    });
    broken.count += 1;
    expect(failedNames(validateSurfing(catalog, broken, meta))).toContain(
      "the index lists every published break once",
    );
  });
});
