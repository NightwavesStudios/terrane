// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ACTIVITY_GROUP_COUNTS } from "../data/activityPlaces";
import { ALPINE_COUNT } from "../lib/alpine";
import { areaCounts, spotSlices } from "../lib/climbingActivities";
import {
  countSpotsByCountry,
  loadClimbingSpot,
  loadClimbingSpots,
  mapPointSpots,
} from "../lib/climbingSpots";
import {
  CATALOGUE_COUNTS,
  CLIMBING_LAYER_COUNTS,
  catalogueVerifiedGroupCount,
} from "../lib/catalogueCounts";
import { FERRATA_COUNT } from "../lib/ferrata";
import { buildSpotFeatures } from "../map/spotFeatures";

/**
 * The map draws one point per place, not one per section.
 *
 * The committed shards are served through the real loader, so the test checks
 * the rows the app actually holds and the features the globe actually builds.
 * The Palisades near Atlanta carry ten published sections; only the crag itself
 * may become a marker, and a section must still resolve by its own slug.
 */

const realFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    const match = /^\/data\/climbing-spots\/(\d+)\.json\.gz$/.exec(url.pathname);
    if (!match) return new Response("not found", { status: 404 });
    const text = await readFile(
      path.join(process.cwd(), "data", "climbing-spots", `${match[1]}.json`),
      "utf8",
    );
    return new Response(text, { status: 200 });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("climbing map points", () => {
  it("draws the Palisades family as one point and leaves every section off the map", async () => {
    const rows = await loadClimbingSpots();
    const family = rows.filter(
      (spot) => spot.key === "obd440e0c68a70" || spot.parentKey === "obd440e0c68a70",
    );

    expect(family.length).toBeGreaterThan(8);
    expect(family.filter((spot) => spot.mapPoint)).toHaveLength(1);
    expect(
      family.find((spot) => spot.name === "Trump's Wall Area")?.mapPoint,
    ).toBe(false);

    const features = buildSpotFeatures(rows);
    /* The display fix moves the article to the front; the slug still comes
       from the source name, so the key is the stable filter. */
    const palisades = features.filter(
      (feature) =>
        feature.properties.slug === "palisades-the-obd440e0c68a70",
    );
    expect(palisades).toHaveLength(1);
    expect(palisades[0].properties.name).toBe("The Palisades");
    expect(palisades[0].geometry.coordinates).toEqual([-84.4413, 33.89129]);
    expect(
      features.filter((feature) => feature.properties.name === "Trump's Wall Area"),
    ).toHaveLength(0);
  }, 60_000);

  it("counts the four activities from the rows the map draws", async () => {
    const rows = await loadClimbingSpots();
    const points = mapPointSpots(rows);
    const features = buildSpotFeatures(rows);

    /* Every drawn marker is one map point with a placeable coordinate: no
       section, no extra feature. A whole-degree row keeps its page and its
       count but is not placed, so it is not a feature. */
    const unplaceable = points.filter(
      (spot) => spot.coordinateQuality !== "mapped",
    );
    expect(unplaceable).toHaveLength(33);
    expect(features).toHaveLength(points.length - unplaceable.length);
    expect(features).toHaveLength(9_099);
    expect(points.length).toBe(9_132);

    const counts = areaCounts(points);
    expect({
      bouldering: counts.get("bouldering") ?? 0,
      single: counts.get("single-pitch-climbing") ?? 0,
      multi: counts.get("multi-pitch-climbing") ?? 0,
      ice: counts.get("ice-climbing") ?? 0,
    }).toEqual({ bouldering: 3_055, single: 6_681, multi: 463, ice: 219 });
  }, 60_000);

  it("country totals add up to the catalogue total", async () => {
    const rows = await loadClimbingSpots();
    const points = mapPointSpots(rows);
    const countries = countSpotsByCountry(points);

    /* The country list counts the rows the catalogue counts: one per map
       point. Counting only the top-level rows left it 1,536 rows short and
       put the United States below Germany, France and Poland. */
    expect(points).toHaveLength(9_132);
    expect(
      countries.reduce((total, [, count]) => total + count, 0),
    ).toBe(points.length);
    expect(countries[0][0]).toBe("United States");
    expect(countries[0][1]).toBe(1_644);
    expect(countries.reduce((total, [, count]) => total + count, 0)).toBe(
      CLIMBING_LAYER_COUNTS.mapPoints + 33,
    );
  }, 60_000);

  it("sums every drawn place's pie shares to one", async () => {
    const points = mapPointSpots(await loadClimbingSpots());
    for (const spot of points) {
      const slices = spotSlices(spot.disciplines);
      if (!slices.length) continue;
      const total = slices.reduce((sum, slice) => sum + slice.share, 0);
      expect(total, spot.slug).toBeCloseTo(1, 10);
    }
  }, 60_000);

  it("counts the Climbing category from the layers the globe draws", async () => {
    const points = mapPointSpots(await loadClimbingSpots());
    const placed = points.filter(
      (spot) => spot.coordinateQuality === "mapped",
    );

    /* This is the drift gate for every climbing count in the UI: the constant
       in catalogueCounts, the two catalogues and the drawn spot rows must
       agree. A change to the doability gate fails here, not on the live site. */
    expect(CLIMBING_LAYER_COUNTS.mapPoints).toBe(placed.length);
    expect(CLIMBING_LAYER_COUNTS.ferrata).toBe(FERRATA_COUNT);
    expect(CLIMBING_LAYER_COUNTS.alpine).toBe(ALPINE_COUNT);
    expect(CLIMBING_LAYER_COUNTS.activityPlaces).toBe(
      ACTIVITY_GROUP_COUNTS.climbing,
    );
    expect(
      CATALOGUE_COUNTS.climbing,
      "drawn crag points + ferrata routes + alpine objectives + climbing activity places",
    ).toBe(
      placed.length +
        FERRATA_COUNT +
        ALPINE_COUNT +
        ACTIVITY_GROUP_COUNTS.climbing,
    );
    expect(catalogueVerifiedGroupCount("climbing")).toBe(
      CATALOGUE_COUNTS.climbing,
    );
  }, 60_000);

  it("keeps a section reachable by its slug", async () => {
    const section = await loadClimbingSpot("trump-s-wall-area-116848745");
    expect(section?.name).toBe("Trump's Wall Area");
    expect(section?.mapPoint).toBe(false);
    expect(section?.parentKey).toBe("obd440e0c68a70");
  }, 30_000);
});
