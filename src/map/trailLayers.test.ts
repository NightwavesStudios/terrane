import { describe, expect, it } from "vitest";
import type { MapArea, MapTrail } from "../lib/mapCells";
import {
  MAP_SHAPE_FILL_OPACITY,
  MAP_SHAPE_LINE_WIDTH,
  areaFeatures,
  trailFeatures,
} from "./trailLayers";

/**
 * The shapes the map draws and the click reads.
 *
 * A trail is one line with its own place on it, never a point. An area is a
 * closed ring, so a click inside the zone lands on the place. Both carry the
 * slug and the kind the click rule needs, and both keep the one shared look.
 */

const trail: MapTrail = {
  slug: "7-up-bike-trail",
  name: "7-Up Bike Trail",
  kind: "trail",
  region: "Moab, Utah",
  lengthKm: 3.52,
  line: [
    [-109.77623, 38.58207],
    [-109.77656, 38.58261],
    [-109.77682, 38.58302],
  ],
};

const area: MapArea = {
  slug: "18-road",
  name: "18 Road",
  kind: "riding-area",
  ring: [
    [-108.7, 39.3],
    [-108.6, 39.3],
    [-108.6, 39.4],
    [-108.7, 39.4],
  ],
};

describe("map shapes", () => {
  it("gives a trail one line and no point", () => {
    const [feature] = trailFeatures([trail]);
    expect(feature.geometry.type).toBe("LineString");
    if (feature.geometry.type !== "LineString") return;
    expect(feature.geometry.coordinates).toHaveLength(3);
    expect(feature.properties).toEqual({
      slug: "7-up-bike-trail",
      name: "7-Up Bike Trail",
      kind: "trail",
    });
  });

  it("closes an area ring so a click lands inside it", () => {
    const [feature] = areaFeatures([area]);
    expect(feature.geometry.type).toBe("Polygon");
    if (feature.geometry.type !== "Polygon") return;
    const ring = feature.geometry.coordinates[0];
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(ring[0]).toEqual([-108.7, 39.3]);
    expect(feature.properties.kind).toBe("area");
  });

  it("keeps one look for every activity", () => {
    expect(MAP_SHAPE_LINE_WIDTH).toBe(2);
    expect(MAP_SHAPE_FILL_OPACITY).toBeLessThan(0.5);
  });
});
