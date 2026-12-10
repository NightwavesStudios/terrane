import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import type { Units } from "../lib/format";
import {
  CLIMBING_LAYER_COLORS,
  CLIMBING_MARKER_COLORS,
  CLIMBING_MARKER_DISCIPLINES,
  CLIMBING_MARKER_FALLBACK,
} from "../lib/spotMarker";
import { ACTIVITY_GROUP_DEFINITIONS } from "../types/activity";
import { POI_CATEGORIES, type PoiFeature } from "./poiFeatures";
import {
  POI_PIE_PREFIX,
  poiCategoryColor,
  poiPieIconSize,
} from "./poiClusterIcon";
import { spotMarkerIconSize } from "./spotMarkerIcon";
import { peakLabelField } from "./style";

/**
 * The one clustered layer stack for every point record.
 *
 * A group is a category pie with a number; a single place is a dot. Both come
 * from the same source, so the number on a group is the number of places under
 * it and no place can be drawn outside every group at one zoom and inside one
 * at another. There is no per-tier source and no per-category source: one
 * index decides the split.
 */
export const POI_SOURCE = "poi-places";
export const POI_CLUSTERS = "poi-clusters";
export const POI_CLUSTER_PIE = "poi-cluster-pie";
export const POI_CLUSTER_COUNT = "poi-cluster-count";
export const POI_POINTS = "poi-points";
export const POI_SPLIT_POINTS = "poi-split-points";
export const POI_HIT = "poi-hit";
export const POI_PEAK_LABELS = "poi-peak-labels";
export const POI_PLACE_LABELS = "poi-place-labels";

export const POI_LAYERS = [
  POI_CLUSTERS,
  POI_CLUSTER_PIE,
  POI_CLUSTER_COUNT,
  POI_POINTS,
  POI_SPLIT_POINTS,
  POI_HIT,
  POI_PEAK_LABELS,
  POI_PLACE_LABELS,
] as const;

/** Layers a click asks for a group first. */
export const POI_CLUSTER_LAYERS = [POI_CLUSTERS, POI_CLUSTER_PIE] as const;

/** Places closer than this many screen pixels share one group. */
const POI_CLUSTER_RADIUS = 48;
/** From this zoom up every place is drawn as its own dot. */
export const POI_CLUSTER_MAX_ZOOM = 12;

const ACTIVITY_COLORS = Object.fromEntries(
  ACTIVITY_GROUP_DEFINITIONS.map((group) => [group.id, group.color]),
) as Record<string, string>;

/* The solid marker colour of a one-discipline spot. The four colours live in
   `lib/spotMarker`, so the map, the legend, the card and the page read one
   list; a spot whose styles fold into none of the four keeps the climbing
   category colour instead of inventing a fifth discipline. */
const SPOT_LEAD_COLOR = [
  "match",
  ["get", "lead"],
  ...CLIMBING_MARKER_DISCIPLINES.flatMap((discipline) => [
    discipline,
    CLIMBING_MARKER_COLORS[discipline],
  ]),
  CLIMBING_MARKER_FALLBACK,
] as unknown as never;

/* A climbing point keeps its discipline colour; every other place uses its
   category colour. One colour rule for a lone dot at every zoom. */
const POI_POINT_COLOR = [
  "match",
  ["get", "category"],
  "spot",
  SPOT_LEAD_COLOR,
  "ferrata",
  CLIMBING_LAYER_COLORS.ferrata,
  "alpine",
  CLIMBING_LAYER_COLORS.alpine,
  "peak",
  poiCategoryColor("peak"),
  "cave",
  poiCategoryColor("cave"),
  ...Object.entries(ACTIVITY_COLORS).flatMap(([group, color]) => [group, color]),
  poiCategoryColor("spot"),
] as unknown as never;

/* Every group carries one counter per category, summed by MapLibre over all of
   its members, so the pie and the number describe the same set of places. */
const POI_CLUSTER_PROPERTIES = {
  ...Object.fromEntries(
    POI_CATEGORIES.map((category, index) => [
      `c${index}`,
      ["+", ["case", ["==", ["get", "category"], category], 1, 0]],
    ]),
  ),
  verified: ["+", ["case", ["get", "verified"], 1, 0]],
} as Record<string, [unknown, unknown]>;

/* One bit per category, in POI_CATEGORIES order, so the missing-image
   resolver can draw the exact pie a group needs. */
const POI_PIE_ICON = [
  "concat",
  POI_PIE_PREFIX,
  ...POI_CATEGORIES.map((_, index) => [
    "case",
    [">", ["coalesce", ["get", `c${index}`], 0], 0],
    "1",
    "0",
  ]),
] as unknown as never;

function clusterCountField(): never {
  return ["get", "point_count_abbreviated"] as unknown as never;
}

/** Summit labels follow the reader's unit choice. */
export function applyPoiPeakLabelUnits(map: MapLibreMap, units: Units) {
  if (!map.getLayer(POI_PEAK_LABELS)) return;
  map.setLayoutProperty(POI_PEAK_LABELS, "text-field", peakLabelField(units));
}

function pointer(map: MapLibreMap, layer: string) {
  map.on("mouseenter", layer, () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", layer, () => {
    map.getCanvas().style.cursor = "";
  });
}

/**
 * Create the source and its layers once, then replace the data on every update.
 * Clusters are drawn below `POI_CLUSTER_MAX_ZOOM` and single places at and
 * above it, so the two states never overlap and no place falls between them.
 */
export function ensurePoiLayers(
  map: MapLibreMap,
  features: readonly PoiFeature[],
  units: Units,
) {
  const data = {
    type: "FeatureCollection" as const,
    features,
  };
  const existing = map.getSource(POI_SOURCE) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }

  map.addSource(POI_SOURCE, {
    type: "geojson",
    data,
    cluster: true,
    clusterMaxZoom: POI_CLUSTER_MAX_ZOOM,
    clusterRadius: POI_CLUSTER_RADIUS,
    clusterProperties: POI_CLUSTER_PROPERTIES,
  });

  /* The base is a hit target under the pie. It stays inside the pie's edge so
     it cannot read as a dark rim around the category colours. */
  map.addLayer({
    id: POI_CLUSTERS,
    type: "circle",
    source: POI_SOURCE,
    maxzoom: POI_CLUSTER_MAX_ZOOM,
    filter: ["has", "point_count"],
    paint: {
      "circle-color": "#101820",
      "circle-radius": [
        "step",
        ["get", "point_count"],
        10,
        10,
        14,
        50,
        18,
        200,
        23,
      ],
      "circle-opacity": 0.95,
    },
  });

  map.addLayer({
    id: POI_CLUSTER_PIE,
    type: "symbol",
    source: POI_SOURCE,
    maxzoom: POI_CLUSTER_MAX_ZOOM,
    filter: ["has", "point_count"],
    layout: {
      "icon-image": POI_PIE_ICON,
      "icon-size": [
        "step",
        ["get", "point_count"],
        poiPieIconSize(19),
        10,
        poiPieIconSize(27),
        50,
        poiPieIconSize(36),
        200,
        poiPieIconSize(45),
      ],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });

  map.addLayer({
    id: POI_CLUSTER_COUNT,
    type: "symbol",
    source: POI_SOURCE,
    maxzoom: POI_CLUSTER_MAX_ZOOM,
    filter: ["has", "point_count"],
    layout: {
      "text-field": clusterCountField(),
      "text-font": ["Noto Sans Bold"],
      "text-size": [
        "step",
        ["get", "point_count"],
        7.5,
        10,
        8.5,
        50,
        9.5,
        200,
        11,
      ],
      "text-allow-overlap": true,
    },
    paint: { "text-color": "#05070c" },
  });

  /* One discipline is one solid circle in that discipline's colour; every
     other family uses its category colour. The radius is the same at every
     zoom, so two lone places never look like different kinds of place. */
  map.addLayer({
    id: POI_POINTS,
    type: "circle",
    source: POI_SOURCE,
    minzoom: POI_CLUSTER_MAX_ZOOM,
    filter: ["!=", ["get", "split"], 1],
    paint: {
      "circle-color": POI_POINT_COLOR,
      "circle-radius": 3.6,
      "circle-stroke-width": 0.6,
      "circle-stroke-color": "rgba(5, 7, 12, 0.85)",
      "circle-opacity": 0.94,
    },
  });

  /* More than one climbing discipline is one generated pie image per share
     split, asked for by name the first time it is drawn. The size stays in the
     same class as a solid dot. */
  map.addLayer({
    id: POI_SPLIT_POINTS,
    type: "symbol",
    source: POI_SOURCE,
    minzoom: POI_CLUSTER_MAX_ZOOM,
    filter: ["==", ["get", "split"], 1],
    layout: {
      "icon-image": ["get", "marker"],
      "icon-size": [
        "interpolate",
        ["linear"],
        ["zoom"],
        POI_CLUSTER_MAX_ZOOM,
        spotMarkerIconSize(9),
        14,
        spotMarkerIconSize(11),
        16,
        spotMarkerIconSize(13),
      ],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-padding": 0,
    },
  });

  /* A marker is deliberately small, but the discovery target should not be. */
  map.addLayer({
    id: POI_HIT,
    type: "circle",
    source: POI_SOURCE,
    minzoom: POI_CLUSTER_MAX_ZOOM,
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": "rgba(5, 7, 12, 0.01)",
      "circle-radius": 12,
    },
  });

  map.addLayer({
    id: POI_PEAK_LABELS,
    type: "symbol",
    source: POI_SOURCE,
    minzoom: Math.max(POI_CLUSTER_MAX_ZOOM, 8),
    filter: ["==", ["get", "kind"], "peak"],
    layout: {
      "text-field": peakLabelField(units),
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 9.5, 9.5, 14, 11],
      "text-letter-spacing": 0.02,
      "text-anchor": "top",
      "text-offset": [0, 0.55],
      "text-max-width": 8,
      "text-padding": 5,
      "text-optional": true,
      "symbol-sort-key": ["-", ["coalesce", ["get", "prominenceM"], 0]],
    },
    paint: {
      "text-color": "#d7e5ee",
      "text-halo-color": "#04070c",
      "text-halo-width": 1.2,
      "text-halo-blur": 0.5,
      "text-opacity": [
        "interpolate",
        ["linear"],
        ["zoom"],
        9.5,
        0,
        10.5,
        0.85,
      ],
    },
  });

  map.addLayer({
    id: POI_PLACE_LABELS,
    type: "symbol",
    source: POI_SOURCE,
    minzoom: Math.max(POI_CLUSTER_MAX_ZOOM, 8),
    filter: ["==", ["get", "kind"], "activity"],
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 8, 9, 13, 11],
      "text-anchor": "top",
      "text-offset": [0, 0.45],
      "text-max-width": 9,
      "text-padding": 5,
      "text-optional": true,
    },
    paint: {
      "text-color": "#d9e7ee",
      "text-halo-color": "#04070c",
      "text-halo-width": 1.1,
    },
  });

  for (const layer of [
    POI_CLUSTERS,
    POI_CLUSTER_PIE,
    POI_HIT,
    POI_PEAK_LABELS,
    POI_PLACE_LABELS,
  ]) {
    pointer(map, layer);
  }
}
