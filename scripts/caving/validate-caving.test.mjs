import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateCaving } from "./validate-caving.mjs";

/**
 * The caving gate has to fail for the reasons it claims, not only pass on the
 * data we happen to ship. Each case below breaks the committed catalogue in
 * one way and names the check that must catch it.
 */

function load() {
  const catalog = JSON.parse(
    readFileSync(path.join(process.cwd(), "data/caving/caves.json"), "utf8"),
  );
  const meta = JSON.parse(
    readFileSync(path.join(process.cwd(), "data/caving/meta.json"), "utf8"),
  );
  return { catalog, meta };
}

function failedNames(result) {
  return result.checks.filter((check) => !check.ok).map((check) => check.name);
}

describe("validateCaving", () => {
  it("passes the catalogue we publish", () => {
    const { catalog, meta } = load();
    const result = validateCaving(catalog, meta);
    expect(failedNames(result)).toEqual([]);
    expect(result.published).toBeGreaterThan(0);
    expect(result.published).toBe(result.counts.VERIFIED);
  });

  it("fails a record with a missing required field", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    delete broken.caves[0].operator;
    const result = validateCaving(broken, meta);
    expect(failedNames(result)).toContain("every record carries its required fields");
  });

  it("fails a record that publishes without a coordinate", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    broken.caves[0].coordinates = null;
    expect(failedNames(validateCaving(broken, meta))).toContain(
      "every record carries its required fields",
    );
  });

  it("fails a record with an unpublished status that claims publication", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    const held = broken.caves.find((cave) => cave.verification !== "VERIFIED");
    held.published = true;
    expect(held).toBeTruthy();
    const result = validateCaving(broken, meta);
    expect(failedNames(result)).toContain("only a VERIFIED record is published");
  });

  it("fails a source without a URL or a retrieval date", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    const [firstId] = Object.keys(broken.sources);
    broken.sources[firstId].url = "";
    const result = validateCaving(broken, meta);
    expect(failedNames(result)).toContain("every source has a URL and a retrieval date");
  });

  it("fails a published field that names no source", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    delete broken.caves[0].fieldSources.coordinates;
    const result = validateCaving(broken, meta);
    expect(failedNames(result)).toContain("every published field names a source");
  });

  it("fails a duplicate cave", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    const copy = structuredClone(broken.caves[0]);
    copy.id = `${copy.id}-copy`;
    copy.slug = `${copy.slug}-copy`;
    broken.caves.push(copy);
    const result = validateCaving(broken, meta);
    expect(failedNames(result)).toContain("no cave is recorded twice");
  });

  it("fails a cave entered twice under a translated name", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    const copy = structuredClone(broken.caves[0]);
    copy.id = `${copy.id}-translated`;
    copy.slug = `${copy.slug}-translated`;
    copy.name = `${copy.name} jaskyna`;
    broken.caves.push(copy);
    const result = validateCaving(broken, meta);
    expect(failedNames(result)).toContain("no cave is recorded twice");
  });

  it("fails a visitor experience with no booking link", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(catalog);
    broken.caves[0].experiences[0].url = "not a link";
    const result = validateCaving(broken, meta);
    expect(failedNames(result)).toContain("every visitor experience is complete");
  });

  it("fails counts that do not describe the records", () => {
    const { catalog, meta } = load();
    const broken = structuredClone(meta);
    broken.published += 1;
    const result = validateCaving(catalog, broken);
    expect(failedNames(result)).toContain(
      "the published count is the number of VERIFIED records",
    );
  });
});
