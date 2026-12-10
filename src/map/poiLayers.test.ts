import { describe, expect, it } from "vitest";
import {
  ensurePoiLayers,
  POI_CLUSTER_MAX_ZOOM,
  POI_CLUSTER_PIE,
  POI_CLUSTERS,
  POI_HIT,
  POI_POINTS,
  POI_PLACE_RADIUS,
  POI_SOURCE,
  POI_SPLIT_POINTS,
} from "./poiLayers";

/**
 * The layer rules that decide whether a single place is drawn at all.
 *
 * The globe used to draw single places only from zoom 12 up, so a place that
 * stood outside every group was absent at world zoom and appeared later with
 * no change of grouping. These tests read the layer spec the map is given and
 * hold it to one rule: a single place is drawn at every zoom, at one size.
 */

interface LayerSpec {
  id: string;
  minzoom?: number;
  maxzoom?: number;
  filter?: unknown;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
}

function build() {
  const layers: LayerSpec[] = [];
  const sources: { id: string; spec: Record<string, unknown> }[] = [];
  const map = {
    getSource: () => undefined,
    addSource: (id: string, spec: Record<string, unknown>) =>
      sources.push({ id, spec }),
    addLayer: (layer: LayerSpec) => layers.push(layer),
    on: () => {},
  };
  ensurePoiLayers(
    map as unknown as Parameters<typeof ensurePoiLayers>[0],
    [],
    "imperial",
  );
  const layer = (id: string) => {
    const found = layers.find((entry) => entry.id === id);
    if (!found) throw new Error(`missing layer ${id}`);
    return found;
  };
  return { layers, sources, layer };
}

describe("single-place layers", () => {
  it("draw a lone place at every zoom, with no zoom floor", () => {
    const { layer } = build();
    for (const id of [POI_POINTS, POI_SPLIT_POINTS, POI_HIT]) {
      expect(layer(id).minzoom).toBeUndefined();
    }
  });

  it("draw a lone place at one size that no zoom ramp can change", () => {
    const { layer } = build();
    expect(layer(POI_POINTS).paint?.["circle-radius"]).toBe(POI_PLACE_RADIUS);
    expect(typeof layer(POI_SPLIT_POINTS).layout?.["icon-size"]).toBe("number");
  });

  it("never draw a group as a single place", () => {
    const { layer } = build();
    for (const id of [POI_POINTS, POI_SPLIT_POINTS, POI_HIT]) {
      expect(JSON.stringify(layer(id).filter)).toContain("point_count");
    }
  });

  it("keep groups below the same clustering ceiling", () => {
    const { layer, sources } = build();
    const source = sources.find((entry) => entry.id === POI_SOURCE);
    expect(source?.spec.clusterMaxZoom).toBe(POI_CLUSTER_MAX_ZOOM);
    expect(source?.spec.clusterRadius).toBe(24);
    for (const id of [POI_CLUSTERS, POI_CLUSTER_PIE]) {
      expect(layer(id).maxzoom).toBe(POI_CLUSTER_MAX_ZOOM);
    }
  });
});
