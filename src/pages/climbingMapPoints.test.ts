// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  loadClimbingSpot,
  loadClimbingSpots,
} from "../lib/climbingSpots";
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
    const palisades = features.filter(
      (feature) => feature.properties.name === "Palisades, The",
    );
    expect(palisades).toHaveLength(1);
    expect(palisades[0].geometry.coordinates).toEqual([-84.4413, 33.89129]);
    expect(
      features.filter((feature) => feature.properties.name === "Trump's Wall Area"),
    ).toHaveLength(0);
  }, 60_000);

  it("keeps a section reachable by its slug", async () => {
    const section = await loadClimbingSpot("trump-s-wall-area-116848745");
    expect(section?.name).toBe("Trump's Wall Area");
    expect(section?.mapPoint).toBe(false);
    expect(section?.parentKey).toBe("obd440e0c68a70");
  }, 30_000);
});
