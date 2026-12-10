import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_CHUNK_COUNT,
  ACTIVITY_META,
} from "../data/activityPlaces";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { ALL_PEAKS } from "../data/catalogue";
import { ALPINE_COUNT } from "./alpine";
import { CATALOGUE_COUNTS } from "./catalogueCounts";
import { FERRATA_COUNT } from "./ferrata";
import { PEAK_AREAS } from "./peakAreas";

interface VerificationReport {
  totals: { seen: number; published: number; quarantined: number };
  categories: Record<
    string,
    {
      seen: number;
      published: number;
      quarantined: number;
      sourceOnly?: number;
    }
  >;
  reasons: Record<string, number>;
  samples: {
    published: { category: string; id: string; name: string }[];
    quarantined: { category: string; id: string; name: string }[];
  };
  checks: Record<string, number>;
}

interface ActivityBundle {
  places: {
    slug: string;
    name: string;
    sources: { url: string }[];
    verification?: {
      status: string;
      method: string;
      source: string;
      sourceUrl: string | null;
    };
    links?: { url: string }[];
  }[];
}

const root = process.cwd();
const report = JSON.parse(
  readFileSync(path.join(root, "data", "poi-verification-report.json"), "utf8"),
) as VerificationReport;
const activityDir = path.join(root, "public", "data", "activity");
const groups = [
  "climbing",
  "mountains-trails",
  "caving",
  "water",
  "cycling-riding",
  "snow-ice",
  "air",
] as const;
const bundles = Object.fromEntries(
  groups.map((group) => [
    group,
    {
      places: Array.from({ length: ACTIVITY_CHUNK_COUNT }, (_, chunk) =>
        JSON.parse(
          readFileSync(
            path.join(activityDir, group, `${chunk}.json`),
            "utf8",
          ),
        ) as ActivityBundle,
      ).flatMap((bundle) => bundle.places),
    },
  ]),
) as Record<(typeof groups)[number], ActivityBundle>;
const search = JSON.parse(
  readFileSync(path.join(activityDir, "search.json"), "utf8"),
) as { places: { s: string }[] };
const index = JSON.parse(
  readFileSync(path.join(activityDir, "index.json"), "utf8"),
) as { groups: Record<string, string> };

describe("catalogue-wide POI verification", () => {
  it("reconciles every source record into published or quarantined", () => {
    expect(report.totals.seen).toBe(
      report.totals.published + report.totals.quarantined,
    );
    for (const [category, counts] of Object.entries(report.categories)) {
      expect(counts.seen, category).toBe(
        counts.published + counts.quarantined,
      );
    }
    expect(report.totals.published).toBeGreaterThan(70_000);
    expect(report.totals.quarantined).toBeGreaterThan(0);
    /* One spot check per shipped family, including the via ferrata and alpine
       catalogues that replaced the old via-ferrata activity layer. */
    expect(
      report.samples.published.map((sample) => sample.category).sort(),
    ).toEqual(["activity", "alpine", "cave", "climbing", "ferrata", "peak", "trail"]);
    expect(report.samples.quarantined.length).toBeGreaterThanOrEqual(3);
  });

  it("keeps generated counts aligned with the published metadata", () => {
    expect(CLIMBING_SPOTS_META.count).toBe(
      report.categories.climbing.published,
    );
    expect(CLIMBING_SPOTS_META.suppressed).toBe(
      report.categories.climbing.quarantined,
    );
    expect(CLIMBING_SPOTS_META.sourceOnly).toBe(
      report.categories.climbing.sourceOnly,
    );
    expect(ACTIVITY_META.count).toBe(CATALOGUE_COUNTS.activity);
    expect(ACTIVITY_META.quarantinedCount).toBe(
      report.categories.activities.quarantined,
    );
    expect(CATALOGUE_COUNTS.cave).toBeLessThanOrEqual(
      report.categories.caves.published,
    );
    expect(CAVES_META.publishedSystems).toBeGreaterThanOrEqual(
      CATALOGUE_COUNTS.cave,
    );
    expect(ALL_PEAKS).toHaveLength(report.categories.peaks.published);
    expect(report.categories.ferrata.published).toBe(FERRATA_COUNT);
    expect(report.categories.alpine.published).toBe(ALPINE_COUNT);
    expect(PEAK_AREAS.length).toBeLessThanOrEqual(
      report.categories.ranges.seen,
    );
  });

  it("keeps every quarantined activity out of search, bundles and direct routes", () => {
    const searchSlugs = new Set(search.places.map((place) => place.s));
    const bundleSlugs = new Set(
      Object.values(bundles).flatMap((bundle) =>
        bundle.places.map((place) => place.slug),
      ),
    );
    const indexSlugs = new Set(Object.keys(index.groups));
    for (const sample of report.samples.quarantined) {
      expect(searchSlugs.has(sample.id), sample.id).toBe(false);
      expect(bundleSlugs.has(sample.id), sample.id).toBe(false);
      expect(indexSlugs.has(sample.id), sample.id).toBe(false);
    }
    expect(report.checks.activityQuarantineLeaks).toBe(0);
    expect(report.checks.activityQuarantinedAbsentFromSearch).toBe(
      report.categories.activities.quarantined,
    );
    expect(report.checks.activityQuarantinedAbsentFromBundles).toBe(
      report.categories.activities.quarantined,
    );
    expect(report.checks.activityQuarantinedAbsentFromIndex).toBe(
      report.categories.activities.quarantined,
    );
  });

  it("keeps every published activity record sourced and non-OSM outbound", () => {
    for (const group of groups) {
      for (const place of bundles[group].places) {
        const verification = place.verification;
        expect(verification, place.slug).toBeTruthy();
        const independent =
          verification?.method === "reference_source" ||
          verification?.method === "official_source";
        expect(verification?.status, place.slug).toBe(
          independent ? "independent" : "source-tagged",
        );
        if (!independent) {
          expect(verification?.method, place.slug).toMatch(/^osm_/);
        }
        expect(verification?.source, place.slug).toBeTruthy();
        expect(place.sources.length, place.slug).toBeGreaterThan(0);
        for (const link of place.links ?? []) {
          expect(link.url).not.toMatch(/openstreetmap\.org/i);
        }
        if (place.verification?.sourceUrl) {
          expect(place.verification.sourceUrl).not.toMatch(
            /openstreetmap\.org/i,
          );
        }
      }
    }
  });

  it("reports a reason for the largest quarantines", () => {
    const top = Object.entries(report.reasons).slice(0, 3);
    expect(top.length).toBe(3);
    expect(top[0][0]).toMatch(/^cave:/);
    expect(report.reasons["climbing:no_activity_evidence"]).toBeGreaterThan(0);
    expect(report.reasons["activity:generic_feature_name"]).toBeGreaterThan(0);
  });
});
