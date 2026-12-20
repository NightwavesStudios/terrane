import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import type { MapArea, MapTrail } from "../lib/mapCells";
import { BIKING_MARKER_COLOR } from "../lib/spotMarker";
import { POI_LAYERS } from "./poiLayers";

/**
 * The map's two shapes: a trail is a line, an area is a filled outline.
 *
 * Every activity uses the same look here, and only the colour tells them
 * apart: one line width, one fill opacity, one hover state and one click rule.
 * A point keeps its own marker, so a place is a pin, a zone or a route exactly
 * as the data describes it.
 *
 * An area is only ever drawn from a boundary the data states. Nothing here
 * draws a radius around a point.
 */

/** One line width for every shape, in screen pixels at every zoom. */
export const MAP_SHAPE_LINE_WIDTH = 2;
/** One fill opacity for every area. */
export const MAP_SHAPE_FILL_OPACITY = 0.18;
/** The biking family colour, from the same palette as the pins. */
export const MAP_TRAIL_COLOR = BIKING_MARKER_COLOR;
/** A trail line is easy to tap even where it crosses another. */
export const MAP_TRAIL_HIT_WIDTH = 18;

export const TRAIL_SOURCE = "map-trails";
export const TRAIL_LINE = "map-trail-line";
export const TRAIL_HIT = "map-trail-hit";

export const AREA_SOURCE = "map-areas";
export const AREA_FILL = "map-area-fill";
export const AREA_OUTLINE = "map-area-outline";

/** The layers a click asks for a shape first. */
export const SHAPE_CLICK_LAYERS = [TRAIL_HIT, AREA_FILL] as const;

/** The kinds that are a shape, not a pin. */
export type MapShapeKind = "trail" | "area";

/** A shape the map draws, with the place it opens. */
export interface ShapeFeature {
  type: "Feature";
  properties: { slug: string; name: string; kind: MapShapeKind };
  geometry:
    | { type: "LineString"; coordinates: [number, number][] }
    | { type: "Polygon"; coordinates: [number, number][][] };
}

export function trailFeatures(trails: readonly MapTrail[]): ShapeFeature[] {
  return trails.map((trail) => ({
    type: "Feature",
    properties: { slug: trail.slug, name: trail.name, kind: "trail" },
    geometry: { type: "LineString", coordinates: trail.line },
  }));
}

/** A ring is closed, so a fill can be drawn and a click can land inside it. */
export function areaFeatures(areas: readonly MapArea[]): ShapeFeature[] {
  return areas.map((area) => {
    const ring = area.ring;
    const first = ring[0];
    const last = ring[ring.length - 1];
    const closed =
      first && last && first[0] === last[0] && first[1] === last[1]
        ? ring
        : [...ring, first];
    return {
      type: "Feature",
      properties: { slug: area.slug, name: area.name, kind: "area" },
      geometry: { type: "Polygon", coordinates: [closed] },
    };
  });
}

/**
 * The first place layer already on the map, so a shape always draws under the
 * pins and never on top of them.
 */
function underPlaces(map: MapLibreMap): string | undefined {
  return POI_LAYERS.find((layer) => map.getLayer(layer));
}

function setData(map: MapLibreMap, id: string, data: ShapeFeature[]) {
  const source = map.getSource(id) as GeoJSONSource | undefined;
  source?.setData({
    type: "FeatureCollection",
    features: data,
  } as never);
}

/**
 * Create the shape sources and layers once, then replace their data and their
 * visibility on every update.
 */
export function ensureShapeLayers(
  map: MapLibreMap,
  trails: readonly MapTrail[],
  areas: readonly MapArea[],
  visible: boolean,
) {
  const trailData = trailFeatures(trails);
  const areaData = areaFeatures(areas);
  const before = underPlaces(map);

  if (!map.getSource(TRAIL_SOURCE)) {
    map.addSource(TRAIL_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: trailData } as never,
    });
  } else {
    setData(map, TRAIL_SOURCE, trailData);
  }

  if (!map.getSource(AREA_SOURCE)) {
    map.addSource(AREA_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: areaData } as never,
    });
  } else {
    setData(map, AREA_SOURCE, areaData);
  }

  let created = false;
  if (!map.getLayer(AREA_FILL)) {
    created = true;
    map.addLayer(
      {
        id: AREA_FILL,
        type: "fill",
        source: AREA_SOURCE,
        paint: {
          "fill-color": MAP_TRAIL_COLOR,
          "fill-opacity": MAP_SHAPE_FILL_OPACITY,
        },
      },
      before,
    );
  }

  if (!map.getLayer(AREA_OUTLINE)) {
    map.addLayer(
      {
        id: AREA_OUTLINE,
        type: "line",
        source: AREA_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": MAP_TRAIL_COLOR,
          "line-width": MAP_SHAPE_LINE_WIDTH,
          "line-opacity": 0.9,
        },
      },
      before,
    );
  }

  if (!map.getLayer(TRAIL_LINE)) {
    map.addLayer(
      {
        id: TRAIL_LINE,
        type: "line",
        source: TRAIL_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": MAP_TRAIL_COLOR,
          "line-width": MAP_SHAPE_LINE_WIDTH,
          "line-opacity": 0.95,
        },
      },
      before,
    );
  }

  /* The line is thin, the target is not: the same discovery rule the pins use. */
  if (!map.getLayer(TRAIL_HIT)) {
    map.addLayer(
      {
        id: TRAIL_HIT,
        type: "line",
        source: TRAIL_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "rgba(5, 7, 12, 0.01)",
          "line-width": MAP_TRAIL_HIT_WIDTH,
        },
      },
      before,
    );
  }

  for (const layer of [AREA_FILL, AREA_OUTLINE, TRAIL_LINE, TRAIL_HIT]) {
    if (map.getLayer(layer)) {
      map.setLayoutProperty(layer, "visibility", visible ? "visible" : "none");
    }
  }

  if (created) {
    for (const layer of [TRAIL_HIT, AREA_FILL]) {
      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    }
  }
}
