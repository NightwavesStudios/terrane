import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_CHUNK_COUNT,
  validateActivityPlaces,
  validateClimbingSpots,
  validatePublishedCatalogue,
} from "../../scripts/lib/published-pois.mjs";

const GROUPS = [
  "climbing",
  "mountains-trails",
  "caving",
  "paddling",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
];

const VERIFICATION = {
  status: "source-tagged",
  method: "osm_activity_tag",
  source: "OpenStreetMap",
  checkedAt: "2026-12-06",
};

function bundleFixture() {
  const root = mkdtempSync(path.join(tmpdir(), "terrane-pois-"));
  const dir = path.join(root, "public", "data", "activity");
  mkdirSync(dir, { recursive: true });
  for (const group of GROUPS) {
    const groupDir = path.join(dir, group);
    mkdirSync(groupDir, { recursive: true });
    for (let chunk = 0; chunk < ACTIVITY_CHUNK_COUNT; chunk += 1) {
      writeFileSync(
        path.join(groupDir, `${chunk}.json`),
        JSON.stringify({ places: [] }),
      );
    }
  }
  writeFileSync(
    path.join(dir, "air", "0.json"),
    JSON.stringify({
      places: [
        {
          slug: "bad-source",
          name: "Bad source",
          activities: ["paragliding"],
          lat: 46.1,
          lon: 7.2,
          sources: [],
          verification: VERIFICATION,
        },
        {
          slug: "bad-point",
          name: "Bad point",
          activities: ["paragliding"],
          lat: 120,
          lon: 7.2,
          sources: [{ label: "Wikipedia", url: "https://example.com/a" }],
          verification: VERIFICATION,
        },
        {
          slug: "bad-activity",
          name: "Bad activity",
          activities: ["spaceflight"],
          lat: 46.1,
          lon: 7.2,
          sources: [{ label: "Wikipedia", url: "https://example.com/b" }],
          verification: VERIFICATION,
        },
        {
          slug: "bad-verification",
          name: "Bad verification",
          activities: ["paragliding"],
          lat: 46.1,
          lon: 7.2,
          sources: [{ label: "Wikipedia", url: "https://example.com/e" }],
          verification: { status: "guessed" },
        },
        {
          slug: "duplicate-one",
          name: "Twin Peak",
          activities: ["paragliding"],
          lat: 46.2,
          lon: 7.3,
          sources: [{ label: "Wikipedia", url: "https://example.com/c" }],
          verification: VERIFICATION,
        },
        {
          slug: "duplicate-two",
          name: "Twin Peak",
          activities: ["paragliding"],
          lat: 46.2,
          lon: 7.3,
          sources: [{ label: "Wikipedia", url: "https://example.com/d" }],
          verification: VERIFICATION,
        },
      ],
    }),
  );
  return root;
}

describe("shipped POI payloads", () => {
  it("pass every rule the app relies on", async () => {
    const result = await validatePublishedCatalogue(process.cwd());

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.counts.recordsChecked).toBeGreaterThan(20_000);
    expect(result.counts.recordsChecked).toBeLessThan(22_000);
    expect(result.counts.exactUrlCitations).toBe(result.counts.recordsChecked);
    expect(result.counts.openBetaAreaCitations).toBeGreaterThanOrEqual(0);
    for (const family of Object.values(result.families)) {
      expect(family.checked, family.family).toBeGreaterThan(0);
    }
  });

  it("rejects a bad record instead of dropping it silently", () => {
    const root = bundleFixture();
    try {
      const result = validateActivityPlaces(root);
      const codes = result.errors.map((failure) => failure.code);
      expect(codes).toContain("missing_source");
      expect(codes).toContain("invalid_coordinates");
      expect(codes).toContain("unknown_activity");
      expect(codes).toContain("invalid_verification");
      expect(codes).toContain("duplicate_identity");
      expect(result.checked).toBe(6);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects a climbing row that has only a dataset id", () => {
    const root = mkdtempSync(path.join(tmpdir(), "terrane-climbing-"));
    const dir = path.join(root, "data", "climbing-spots");
    mkdirSync(dir, { recursive: true });
    const base = ["Crag", "105714336", "USA", "Colorado", 39.1, -105.2, "c", null, [], [["sport", 1]]];
    writeFileSync(
      path.join(dir, "0.json"),
      JSON.stringify([
        [...base, 3, null, 0, null],
        [
          "OpenBeta crag",
          "ob0046f520e281",
          "Canada",
          "British Columbia",
          49.3,
          -123.2,
          "c",
          null,
          [],
          [["trad", 1]],
          1,
          null,
          1,
          "https://openbeta.io/area/0046f520-e281-5c2e-8625-b67ab850d30a",
        ],
        [
          "No page",
          "obdeadbeefcafe",
          "Chile",
          "Valle",
          -33.1,
          -70.2,
          "c",
          null,
          [],
          [["sport", 2]],
          1,
          null,
          1,
          null,
        ],
      ]),
    );
    try {
      const result = validateClimbingSpots(root);
      expect(result.errors.map((failure) => [failure.id, failure.code])).toEqual([
        ["obdeadbeefcafe", "missing_source"],
      ]);
      expect(result.checked).toBe(3);
      expect(result.citations).toEqual({ url: 2, openBetaArea: 1 });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
