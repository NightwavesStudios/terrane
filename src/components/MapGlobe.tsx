import { useEffect, useMemo, useRef, useState } from "react";
import {
  AttributionControl,
  LngLat,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type IControl,
} from "maplibre-gl";
import type { AlpineObjective } from "../lib/alpine";
import type { Cave } from "../lib/caving";
import type { ClimbingSpot, SpotDiscipline } from "../lib/climbingSpots";
import type { MapArea, MapSurfBreak, MapTrail } from "../lib/mapCells";
import type { UserLocation } from "../types/location";
import type { FerrataRoute } from "../lib/ferrata";

import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  boundsCenter,
  boundsFitZoom,
  boundsOfPoints,
  clusterDiscoveryZoom,
  peakFocusPadding,
  peakFocusZoom,
  selectionZoom,
  worldZoom,
  type GeoBounds,
} from "../lib/camera";
import { markerClick } from "../lib/markerClick";
import { buildPoiFeatures, type PoiKind } from "../map/poiFeatures";
import {
  POI_COUNT_DISC_PAINT,
  POI_COUNT_KEY,
  POI_COUNT_PIE_LAYOUT,
  POI_COUNT_TEXT_KEY,
  POI_COUNT_TEXT_LAYOUT,
  POI_COUNT_TEXT_PAINT,
  POI_PIE_PIXEL_RATIO,
  POI_PIE_PREFIX,
  poiCountText,
  poiPieImage,
} from "../map/poiClusterIcon";
import {
  ensurePoiLayers,
  POI_CLUSTER_PIE,
  POI_CLUSTERS,
  POI_HIT,
  POI_SOURCE,
} from "../map/poiLayers";
import { SPOT_MARKER_PREFIX, SPOT_MARKER_PIXEL_RATIO, spotMarkerImage } from "../map/spotMarkerIcon";
import { createStyle } from "../map/style";
import {
  SHAPE_CLICK_LAYERS,
  ensureShapeLayers,
  type MapShapeKind,
} from "../map/trailLayers";
import { buildUserLocationFeatures } from "../map/userLocation";

setWorkerUrl(maplibreWorkerUrl);

const WORLD: [number, number] = [12, 22];

/**
 * The old camera's height ramp: the wider the view, the more the relief has to
 * be stretched to read as height at all.
 */
function terrainExaggeration(zoom: number): number {
  const stops: [number, number][] = [
    [0, 2.8],
    [3, 2.6],
    [6, 2.2],
    [9, 1.85],
    [12, 1.6],
    [14, 1.45],
  ];
  if (zoom <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i += 1) {
    const [z0, v0] = stops[i - 1];
    const [z1, v1] = stops[i];
    if (zoom <= z1) return v0 + ((zoom - z0) / (z1 - z0)) * (v1 - v0);
  }
  return stops[stops.length - 1][1];
}

const USER_LOCATION_LAYERS = [
  "user-location-accuracy",
  "user-location-outline",
  "user-location-halo",
  "user-location-dot",
  "user-location-label",
] as const;

/** Draw the current fix and its honest accuracy circle, or clear both. */
function ensureUserLocationLayers(
  map: MapLibreMap,
  location: UserLocation | null,
) {
  if (!location) {
    for (const layer of [...USER_LOCATION_LAYERS].reverse()) {
      if (map.getLayer(layer)) map.removeLayer(layer);
    }
    if (map.getSource("user-location")) map.removeSource("user-location");
    return;
  }

  const data = {
    type: "FeatureCollection" as const,
    features: buildUserLocationFeatures(location),
  };
  const existing = map.getSource("user-location") as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
    return;
  }

  map.addSource("user-location", { type: "geojson", data });

  map.addLayer({
    id: "user-location-accuracy",
    type: "fill",
    source: "user-location",
    filter: ["==", ["get", "kind"], "accuracy"],
    paint: {
      "fill-color": "#8fd7ff",
      "fill-opacity": 0.12,
    },
  });

  map.addLayer({
    id: "user-location-outline",
    type: "line",
    source: "user-location",
    filter: ["==", ["get", "kind"], "accuracy"],
    paint: {
      "line-color": "rgba(143, 215, 255, 0.55)",
      "line-width": 1,
    },
  });

  map.addLayer({
    id: "user-location-halo",
    type: "circle",
    source: "user-location",
    filter: ["==", ["get", "kind"], "point"],
    paint: {
      "circle-color": "rgba(124, 224, 192, 0.2)",
      "circle-radius": 15,
      "circle-stroke-width": 1,
      "circle-stroke-color": "rgba(124, 224, 192, 0.55)",
    },
  });

  map.addLayer({
    id: "user-location-dot",
    type: "circle",
    source: "user-location",
    filter: ["==", ["get", "kind"], "point"],
    paint: {
      "circle-color": "#bff6e6",
      "circle-radius": 5.5,
      "circle-stroke-width": 2,
      "circle-stroke-color": "#05070c",
    },
  });

  map.addLayer({
    id: "user-location-label",
    type: "symbol",
    source: "user-location",
    filter: ["==", ["get", "kind"], "point"],
    layout: {
      "text-field": "You",
      "text-font": ["Noto Sans Bold"],
      "text-size": 10,
      "text-offset": [0, 1.5],
      "text-anchor": "top",
      "text-allow-overlap": true,
    },
    paint: {
      "text-color": "#dff8f0",
      "text-halo-color": "#05070c",
      "text-halo-width": 2,
    },
  });
}

interface FitPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Keep a fitted collection clear of the nav, the map-tools stack and the
 * bottom bar, with equal insets on each axis.
 *
 * `cameraForBounds` centres the bounds inside its padded box, but a zoom step
 * pivots on the canvas centre. An asymmetric box therefore leaves the fitted
 * centre offset, and the first zoom step slides the wide-side members off the
 * frame. Equal insets keep the collection centred, so the headroom is real;
 * the larger side of the chrome sets the inset.
 */
function collectionPadding(width: number): FitPadding {
  if (width <= 900) {
    return { top: 250, right: 64, bottom: 250, left: 64 };
  }
  return { top: 120, right: 300, bottom: 120, left: 300 };
}

function normalizeLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Fit a geographic box with MapLibre's own camera maths. Longitudes are
 * shifted around the box centre first, so a date-line box stays its real
 * width instead of being read by LngLatBounds as a world-spanning box.
 */
function fitCameraForBounds(
  map: MapLibreMap,
  bounds: GeoBounds,
  padding: FitPadding,
): { center: [number, number]; zoom: number } | null {
  const centerLon = (bounds.west + bounds.east) / 2;
  const west = bounds.west - centerLon;
  const east = bounds.east - centerLon;
  const camera = map.cameraForBounds(
    [
      [west, bounds.south],
      [east, bounds.north],
    ],
    { padding, bearing: 0, pitch: 0 },
  );
  if (!camera?.center || typeof camera.zoom !== "number") return null;
  const cameraCenter = LngLat.convert(camera.center);
  return {
    center: [
      normalizeLongitude(cameraCenter.lng + centerLon),
      cameraCenter.lat,
    ],
    zoom: camera.zoom,
  };
}

/**
 * Read every member of a cluster, not a sample. The current catalogue is
 * small, but the loop is paged so a larger source cannot silently bring back
 * the old "too big to fit, dive anyway" behaviour.
 */
async function collectClusterLeaves(
  source: GeoJSONSource,
  clusterId: number,
  pointCount: number,
): Promise<[number, number][]> {
  const total = Math.max(0, Math.floor(pointCount));
  if (!total) return [];
  const pageSize = Math.min(5000, total);
  const points: [number, number][] = [];
  let offset = 0;

  while (offset < total) {
    const batch = await source.getClusterLeaves(
      clusterId,
      Math.min(pageSize, total - offset),
      offset,
    );
    if (!batch.length) break;
    offset += batch.length;
    for (const leaf of batch) {
      const coordinates = (
        leaf.geometry as { coordinates?: [number, number] } | undefined
      )?.coordinates;
      if (coordinates) points.push(coordinates);
    }
  }

  return points;
}

/** The old way back to the opening camera. */
class ResetControl implements IControl {
  private map: MapLibreMap | null = null;

  private onClick = () => {
    const map = this.map;
    if (!map) return;
    map.easeTo({
      center: WORLD,
      zoom: worldZoom(window.innerWidth, window.innerHeight),
      bearing: 0,
      pitch: 0,
      duration: 900,
      essential: true,
      padding: { left: 0, top: 0, right: 0, bottom: 0 },
    });
  };

  onAdd(map: MapLibreMap) {
    this.map = map;
    const group = document.createElement("div");
    group.className = "maplibregl-ctrl maplibregl-ctrl-group map-reset-group";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-reset";
    button.title = "Reset the view";
    button.setAttribute("aria-label", "Reset the view");
    button.textContent = "↺";
    button.addEventListener("click", this.onClick);
    group.appendChild(button);
    return group;
  }

  onRemove() {
    this.map = null;
  }
}

interface GlobeFocus {
  bounds: GeoBounds;
  token: number;
}

interface Props {
  spots?: ClimbingSpot[];
  /** Trails are lines, drawn as one shape each, never as a pin. */
  trails?: readonly MapTrail[];
  /** Areas are outlines the data holds a real boundary for. */
  areas?: readonly MapArea[];
  showShapes?: boolean;
  /** Surf breaks are points, drawn in the water colour. */
  surfBreaks?: readonly MapSurfBreak[];
  showSurfBreaks?: boolean;
  ferrata?: readonly FerrataRoute[];
  alpine?: readonly AlpineObjective[];
  caves?: readonly Cave[];
  showSpots?: boolean;
  showFerrata?: boolean;
  showAlpine?: boolean;
  showCaves?: boolean;
  /** When set, only climbing spots with one of these styles are drawn. */
  visibleSpotDisciplines?: readonly SpotDiscipline[] | null;
  focus?: GlobeFocus | null;
  location?: UserLocation | null;
  onSelect?: (kind: PoiKind | MapShapeKind, slug: string) => void;
  /** The page of one place. Only a second click on its marker asks for it. */
  onOpenPlace?: (kind: PoiKind | MapShapeKind, slug: string) => void;
  /** The map's view whenever it settles, so the page can load its cells. */
  onView?: (bounds: GeoBounds, zoom: number) => void;
  /** Group counts for cells whose places have not arrived yet. */
  cellCounts?: readonly GlobeCellCount[];
}

/** One cell's count, drawn over the cell until its places arrive. */
export interface GlobeCellCount {
  key: string;
  lon: number;
  lat: number;
  count: number;
  /** Places per category, so the placeholder's pie is the pie a group draws. */
  categories?: {
    spot: number;
    ferrata: number;
    alpine: number;
    cave: number;
    surf?: number;
  };
}

/** The cell counts' source and its three layers, the same three a group has. */
const CELL_COUNT_SOURCE = "map-cell-counts";
const CELL_COUNT_DISC = "map-cell-count-disc";
const CELL_COUNT_PIE = "map-cell-count-pie";
const CELL_COUNT_LABEL = "map-cell-count-label";
const CELL_COUNT_LAYERS = [CELL_COUNT_DISC, CELL_COUNT_PIE, CELL_COUNT_LABEL];

export default function MapGlobe({
  spots = [],
  trails = [],
  areas = [],
  showShapes = true,
  surfBreaks = [],
  showSurfBreaks = false,
  ferrata = [],
  alpine = [],
  caves = [],
  showSpots = true,
  showFerrata = false,
  showAlpine = false,
  showCaves = false,
  visibleSpotDisciplines = null,
  focus = null,
  location = null,
  onSelect,
  onOpenPlace,
  onView,
  cellCounts = [],
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const onOpenPlaceRef = useRef(onOpenPlace);
  const onViewRef = useRef(onView);
  const [failed, setFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const filteredSpots = useMemo(
    () =>
      visibleSpotDisciplines === null
        ? spots
        : spots.filter((spot) =>
            spot.disciplines.some((discipline) =>
              visibleSpotDisciplines.includes(discipline.id),
            ),
          ),
    [spots, visibleSpotDisciplines],
  );

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onOpenPlaceRef.current = onOpenPlace;
  }, [onOpenPlace]);

  useEffect(() => {
    onViewRef.current = onView;
  }, [onView]);

  /* A placeholder carries the very properties a group carries, so the three
     definitions in `poiClusterIcon` draw it as the same circle: same disc,
     same category pie, same number, same size ramp. */
  const cellCountFeatures = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: cellCounts.map((cell) => {
        const parts = [
          cell.categories?.spot ?? 0,
          cell.categories?.ferrata ?? 0,
          cell.categories?.alpine ?? 0,
          cell.categories?.cave ?? 0,
        ];
        /* A wave is drawn by its own layer, not by a group's pie, so a cell of
           surf breaks alone keeps a plain body rather than an empty circle. */
        if (!parts.some((part) => part > 0)) parts[0] = cell.count;
        return {
          type: "Feature" as const,
          properties: {
            key: cell.key,
            [POI_COUNT_KEY]: cell.count,
            [POI_COUNT_TEXT_KEY]: poiCountText(cell.count),
            c0: parts[0],
            c1: parts[1],
            c2: parts[2],
            c3: parts[3],
          },
          geometry: {
            type: "Point" as const,
            coordinates: [cell.lon, cell.lat],
          },
        };
      }),
    }),
    [cellCounts],
  );

  /* A cell's count stands in for places that have not arrived, so it draws
     under the place layers and leaves the moment its cell lands: the page
     stops sending a cell's count in the same update that adds its places, so
     a count and the real circle it becomes can never both draw. */
  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      const source = liveMap.getSource(CELL_COUNT_SOURCE) as
        | GeoJSONSource
        | undefined;
      if (source) {
        source.setData(cellCountFeatures as unknown as never);
        return;
      }
      liveMap.addSource(CELL_COUNT_SOURCE, {
        type: "geojson",
        data: cellCountFeatures as unknown as never,
      });
      liveMap.addLayer({
        id: CELL_COUNT_DISC,
        type: "circle",
        source: CELL_COUNT_SOURCE,
        paint: POI_COUNT_DISC_PAINT as never,
      });
      liveMap.addLayer({
        id: CELL_COUNT_PIE,
        type: "symbol",
        source: CELL_COUNT_SOURCE,
        layout: POI_COUNT_PIE_LAYOUT as never,
      });
      liveMap.addLayer({
        id: CELL_COUNT_LABEL,
        type: "symbol",
        source: CELL_COUNT_SOURCE,
        layout: POI_COUNT_TEXT_LAYOUT as never,
        paint: POI_COUNT_TEXT_PAINT as never,
      });
      /* Under every place and every real group, in the order disc, pie, number. */
      if (liveMap.getLayer(POI_CLUSTERS)) {
        for (const layer of CELL_COUNT_LAYERS) liveMap.moveLayer(layer, POI_CLUSTERS);
      }
      for (const layer of CELL_COUNT_LAYERS) {
        liveMap.on("mouseenter", layer, () => {
          liveMap.getCanvas().style.cursor = "pointer";
        });
        liveMap.on("mouseleave", layer, () => {
          liveMap.getCanvas().style.cursor = "";
        });
      }
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane cell counts", error);
    }
  }, [mapReady, cellCountFeatures]);

  /* A trail is a line and an area is a filled outline: one look for every
     activity, one line width and one opacity, drawn under the pins so a place
     is never hidden by a route. */
  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureShapeLayers(liveMap, trails, areas, showShapes);
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane shape layers", error);
    }
  }, [areas, mapReady, showShapes, trails]);

  /* One feature list for the one source. A hidden category or layer rebuilds
     the list, so a group number counts exactly the rows the map draws. */
  const poiFeatures = useMemo(
    () =>
      buildPoiFeatures({
        spots: showSpots ? filteredSpots : [],
        ferrata: showFerrata ? ferrata : [],
        alpine: showAlpine ? alpine : [],
        caves: showCaves ? caves : [],
        surfBreaks: showSurfBreaks ? surfBreaks : [],
      }),
    [
      filteredSpots,
      ferrata,
      alpine,
      caves,
      surfBreaks,
      showSpots,
      showFerrata,
      showAlpine,
      showCaves,
      showSurfBreaks,
    ],
  );

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensurePoiLayers(liveMap, poiFeatures);
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane POI layers", error);
    }
  }, [mapReady, poiFeatures]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady) return;
    try {
      ensureUserLocationLayers(liveMap, location);
    } catch (error) {
      if (import.meta.env.DEV) console.error("Terrane location layer", error);
    }
  }, [mapReady, location]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady || !location) return;
    const zoom = Math.max(liveMap.getZoom(), 11);
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    liveMap.stop();
    if (reducedMotion) {
      liveMap.jumpTo({
        center: [location.lon, location.lat],
        zoom,
        bearing: 0,
        pitch: 0,
      });
      return;
    }
    liveMap.flyTo({
      center: [location.lon, location.lat],
      zoom,
      bearing: 0,
      pitch: 0,
      duration: 1400,
      essential: true,
    });
  }, [mapReady, location]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap || !mapReady || !focus) return;
    const width = liveMap.getCanvas().clientWidth;
    const fitted = fitCameraForBounds(
      liveMap,
      focus.bounds,
      collectionPadding(width),
    );
    const center = fitted?.center ?? boundsCenter(focus.bounds);
    const zoom = Math.max(0.7, Math.min(9, fitted?.zoom ?? 5));
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    liveMap.stop();
    if (reducedMotion) {
      liveMap.jumpTo({ center, zoom, bearing: 0, pitch: 0 });
      return;
    }
    liveMap.flyTo({
      center,
      zoom,
      bearing: 0,
      pitch: 0,
      curve: 1.25,
      duration: 1200,
      essential: true,
    });
  }, [mapReady, focus]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stage = container.closest(".home");
    stage?.removeAttribute("data-map");
    setFailed(false);
    setMapReady(false);

    let disposed = false;
    let map: MapLibreMap | null = null;
    let ready = false;
    let revealTimer: number | undefined;
    let failTimer: number | undefined;

    function addInteractions(liveMap: MapLibreMap) {
      /* The marker a first click is waiting on. One click selects, the second
         click on that same marker opens the page, at every zoom. */
      let armedMarker: string | null = null;
      /* One mouse gesture can reach the map as two click events at the same
         point. The second is not a second click by the reader, so it must not
         count as one: it would clear the marker the first click just armed. */
      let lastClick: { time: number; x: number; y: number } | null = null;

      function focusPlace(coordinates: [number, number] | undefined) {
        if (!coordinates) return;
        const reducedMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        const center: [number, number] = [coordinates[0], coordinates[1]];
        const currentZoom = liveMap.getZoom();
        /* A click may hold the view or move closer, never pull it out. */
        const zoom = selectionZoom(
          currentZoom,
          peakFocusZoom(currentZoom),
        );
        const padding = peakFocusPadding(window.innerWidth);
        liveMap.stop();
        if (reducedMotion) {
          liveMap.jumpTo({ center, zoom });
        } else {
          liveMap.flyTo({
            center,
            zoom,
            pitch: 30,
            bearing: liveMap.getBearing(),
            padding,
            curve: 1.25,
            duration: 900,
            essential: true,
          });
        }
      }

      /**
       * The one rule for every marker: the first click moves to the place and
       * opens its card, the second click on the same marker opens its page. A
       * single click never opens a page.
       */
      function activateMarker(
        kind: PoiKind | MapShapeKind,
        slug: string,
        coordinates: [number, number] | undefined,
      ) {
        const click = markerClick(armedMarker, kind, slug);
        armedMarker = click.next;
        if (click.action === "open") {
          onOpenPlaceRef.current?.(kind, slug);
          return;
        }
        focusPlace(coordinates);
        /* A via ferrata route and an alpine objective have a page but no place
           card, so their first click only moves the camera to them. */
        if (kind === "ferrata" || kind === "alpine") return;
        onSelectRef.current?.(kind, slug);
      }

      function moveToCluster(
        coordinates: [number, number],
        targetZoom: number,
      ) {
        const currentZoom = liveMap.getZoom();
        /* A cluster may be wider than the current view. The fit must not pull
           the camera out, so the clicked zoom never drops below the view. */
        const zoom = selectionZoom(currentZoom, targetZoom);
        const reducedMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        /* A world-to-region move gets a longer, more deliberate flight than a
           short hop between neighbouring clusters. Keep it bounded so the
           map never turns a dive into an instant jump. */
        const duration = Math.min(
          1500,
          Math.max(750, 650 + Math.abs(targetZoom - currentZoom) * 90),
        );
        liveMap.stop();
        if (reducedMotion) {
          liveMap.jumpTo({
            center: coordinates,
            zoom,
            bearing: 0,
            pitch: 0,
          });
          return;
        }
        liveMap.flyTo({
          center: coordinates,
          zoom,
          bearing: 0,
          pitch: 0,
          curve: 1.3,
          duration,
          essential: true,
        });
      }

      /**
       * Fit every member of the clicked group before choosing the dive. The
       * fit is the ceiling for clusters of any size; only a failed leaf read
       * falls back, and that fallback is a small move rather than the old
       * 10.5–13.5 lunge. The animation length then scales with the distance.
       */
      async function diveIntoCluster(
        source: GeoJSONSource,
        clusterId: number,
        fallbackCenter: [number, number],
        pointCount: number,
      ) {
        const currentZoom = liveMap.getZoom();
        let fitZoom: number | undefined;
        let center = fallbackCenter;
        if (pointCount > 0) {
          try {
            const points = await collectClusterLeaves(
              source,
              clusterId,
              pointCount,
            );
            const bounds = boundsOfPoints(points);
            if (bounds) {
              const canvas = liveMap.getCanvas();
              const fitted = fitCameraForBounds(
                liveMap,
                bounds,
                collectionPadding(canvas.clientWidth),
              );
              if (fitted) {
                center = fitted.center;
                fitZoom = Math.max(liveMap.getMinZoom(), fitted.zoom);
              } else {
                center = boundsCenter(bounds);
                fitZoom = boundsFitZoom(
                  bounds,
                  canvas.clientWidth,
                  canvas.clientHeight,
                  84,
                );
              }
            }
          } catch {
            // Keep the clicked centre; clusterDiscoveryZoom still avoids a lunge.
          }
        }

        moveToCluster(
          center,
          clusterDiscoveryZoom(currentZoom, fitZoom, pointCount),
        );
      }

      liveMap.on("click", (event) => {
        const now = performance.now();
        if (
          lastClick &&
          now - lastClick.time < 500 &&
          Math.hypot(lastClick.x - event.point.x, lastClick.y - event.point.y) < 4
        ) {
          return;
        }
        lastClick = { time: now, x: event.point.x, y: event.point.y };

        const cluster = liveMap.queryRenderedFeatures(event.point, {
          layers: [POI_CLUSTERS, POI_CLUSTER_PIE],
        })[0];
        if (cluster) {
          /* A group is not a place, so it clears any pending second click. */
          armedMarker = null;
          /* A group may hold the view or move closer, never pull it out. */
          const source = liveMap.getSource(POI_SOURCE) as
            | GeoJSONSource
            | undefined;
          const clusterId = Number(cluster.properties?.cluster_id);
          const coordinates = (
            cluster.geometry as { coordinates: [number, number] }
          ).coordinates;
          if (source && Number.isFinite(clusterId)) {
            void diveIntoCluster(
              source,
              clusterId,
              coordinates,
              Number(cluster.properties?.point_count ?? 0),
            );
          }
          return;
        }

        /* A cell count stands in for places that have not arrived: a click on
           it clears any pending marker and moves the camera to it. It holds
           or moves closer, never pulls the view out. */
        const waiting = liveMap.queryRenderedFeatures(event.point, {
          layers: CELL_COUNT_LAYERS,
        })[0];
        if (waiting) {
          armedMarker = null;
          const coordinates = (
            waiting.geometry as { coordinates: [number, number] }
          ).coordinates;
          focusPlace(coordinates);
          return;
        }

        /* A trail or an area is a place too, and it follows the same click
           rule as a pin: the first click selects it, the second opens its
           page. A pin wins over a shape it stands on. */
        const shape = liveMap.queryRenderedFeatures(event.point, {
          layers: [...SHAPE_CLICK_LAYERS],
        })[0];
        if (shape) {
          const shapeSlug = shape.properties?.slug as string | undefined;
          const shapeKind = shape.properties?.kind as MapShapeKind | undefined;
          if (shapeSlug && shapeKind) {
            activateMarker(shapeKind, shapeSlug, [
              event.lngLat.lng,
              event.lngLat.lat,
            ]);
            return;
          }
        }

        const hit = liveMap.queryRenderedFeatures(event.point, {
          layers: [POI_HIT],
        })[0];
        if (hit) {
          const slug = hit.properties?.slug as string | undefined;
          const kind = hit.properties?.kind as PoiKind | undefined;
          const coordinates = (
            hit.geometry as { coordinates?: [number, number] } | undefined
          )?.coordinates;
          if (slug && kind) {
            activateMarker(kind, slug, coordinates);
            return;
          }
        }

        /* A click on empty ground clears the pending marker. */
        armedMarker = null;
      });
    }

    const reveal = () => {
      if (disposed || ready) return;
      ready = true;
      stage?.setAttribute("data-map", "ready");
      /* A slow basemap may pass the failure timer and then load; clear the
         cover instead of leaving a working globe behind an error message. */
      setFailed(false);
    };

    function applyTerrain(liveMap: MapLibreMap) {
      try {
        if (!liveMap.getSource("relief")) return;
        const exaggeration = terrainExaggeration(liveMap.getZoom());
        if (!liveMap.getTerrain()) {
          liveMap.setTerrain({ source: "relief", exaggeration });
        } else if (liveMap.terrain) {
          liveMap.terrain.exaggeration = exaggeration;
          liveMap.triggerRepaint();
        }
      } catch {
        // The globe still renders when relief cannot be built.
      }
    }

    try {
      const openingWorldZoom = worldZoom(
        container.clientWidth,
        container.clientHeight,
      );
      map = new MapLibreMap({
        container,
        style: createStyle({ globe: true }),
        center: location ? [location.lon, location.lat] : WORLD,
        zoom: location ? Math.max(11, openingWorldZoom) : openingWorldZoom,
        pitch: 0,
        minZoom: 0.4,
        maxZoom: 16,
        attributionControl: false,
        dragRotate: true,
        pitchWithRotate: false,
        maxPitch: 68,
        fadeDuration: 260,
        refreshExpiredTiles: false,
        maxTileCacheSize: 48,
        renderWorldCopies: false,
        cooperativeGestures: false,
        doubleClickZoom: true,
        keyboard: true,
        canvasContextAttributes: { antialias: true },
      });

      const liveMap = map;
      mapRef.current = liveMap;
      if (import.meta.env.DEV) {
        (window as unknown as { __terraneMap?: MapLibreMap }).__terraneMap = liveMap;
      }
      liveMap.scrollZoom.setWheelZoomRate(1 / 450);
      liveMap.scrollZoom.setZoomRate(1 / 120);

      liveMap.addControl(
        new NavigationControl({ showCompass: true, showZoom: true, visualizePitch: false }),
        "bottom-left",
      );
      liveMap.addControl(new ResetControl(), "bottom-left");
      liveMap.addControl(new AttributionControl({ compact: true }), "bottom-right");

      const canvas = liveMap.getCanvas();
      canvas.setAttribute("tabindex", "0");
      canvas.setAttribute("aria-label", "Map — arrow keys pan, + and − zoom");

      liveMap.on("error", (event) => {
        if (import.meta.env.DEV) console.error("Terrane map error", event.error);
      });

      /* Every settled view goes back to the page, so it can ask for the cells
         the view touches and keep the ones it already holds. */
      const reportView = () => {
        const bounds = liveMap.getBounds();
        onViewRef.current?.(
          {
            west: bounds.getWest(),
            south: bounds.getSouth(),
            east: bounds.getEast(),
            north: bounds.getNorth(),
          },
          liveMap.getZoom(),
        );
      };
      liveMap.on("load", reportView);
      liveMap.on("moveend", reportView);

      liveMap.on("load", () => {
        if (disposed) return;
        try {
          liveMap.setSky({
            "sky-color": "#05070d",
            "horizon-color": "#2b6c82",
            "fog-color": "#12333f",
            "sky-horizon-blend": 0.7,
            "horizon-fog-blend": 0.25,
            "fog-ground-blend": 0.06,
            "atmosphere-blend": 0.55,
          });
        } catch {
          // Sky is optional.
        }
        applyTerrain(liveMap);
        /* World clusters are pies of their categories. MapLibre asks for the
           icon by its mask name; generate it the first time it is needed. */
        /* A split that fails to draw is not asked for again: MapLibre repeats
           a missing image on every frame it is visible. */
        const attemptedMarkers = new Set<string>();
        liveMap.setMissingStyleImageResolver((id) => {
          if (id.startsWith(SPOT_MARKER_PREFIX)) {
            if (attemptedMarkers.has(id)) return;
            attemptedMarkers.add(id);
            const marker = spotMarkerImage(id);
            if (marker) {
              liveMap.addImage(id, marker, {
                pixelRatio: SPOT_MARKER_PIXEL_RATIO,
              });
            }
            return;
          }
          if (!id.startsWith(POI_PIE_PREFIX)) return;
          if (attemptedMarkers.has(id) || liveMap.hasImage(id)) return;
          attemptedMarkers.add(id);
          const image = poiPieImage(id.slice(POI_PIE_PREFIX.length));
          if (image) {
            liveMap.addImage(id, image, {
              pixelRatio: POI_PIE_PIXEL_RATIO,
            });
          }
        });
        try {
          addInteractions(liveMap);
        } catch (error) {
          console.error("Terrane map layers", error);
        }
        setMapReady(true);
      });

      liveMap.on("zoomend", () => applyTerrain(liveMap));
      liveMap.once("idle", reveal);

      revealTimer = window.setTimeout(reveal, 2500);
      failTimer = window.setTimeout(() => {
        if (!disposed && !ready) setFailed(true);
      }, 18000);

      const resizeObserver = new ResizeObserver(() => liveMap.resize());
      resizeObserver.observe(container);

      return () => {
        disposed = true;
        if (revealTimer !== undefined) window.clearTimeout(revealTimer);
        if (failTimer !== undefined) window.clearTimeout(failTimer);
        resizeObserver.disconnect();
        if (import.meta.env.DEV) {
          const debugWindow = window as unknown as { __terraneMap?: MapLibreMap };
          if (debugWindow.__terraneMap === liveMap) delete debugWindow.__terraneMap;
        }
        if (mapRef.current === liveMap) mapRef.current = null;
        liveMap.remove();
        stage?.removeAttribute("data-map");
      };
    } catch {
      setFailed(true);
      return () => {
        disposed = true;
        stage?.removeAttribute("data-map");
      };
    }
  }, [retryKey]);

  return (
    <div className="globe">
      <div
        ref={containerRef}
        className="globe__canvas"
        role="region"
        aria-label="Interactive globe. Drag to orbit and scroll or pinch to zoom."
      />

      {failed ? (
        <div className="globe__cover globe__cover--error" role="alert">
          <strong>The globe could not draw.</strong>
          <span>The basemap may be unavailable from this network.</span>
          <button
            type="button"
            className="button button--small"
            onClick={() => setRetryKey((key) => key + 1)}
          >
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
