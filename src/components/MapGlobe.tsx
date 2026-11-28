import { useEffect, useRef, useState } from "react";
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type IControl,
} from "maplibre-gl";
import type { Peak } from "../types/geography";
import type { Units } from "../lib/format";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  clusterDiscoveryZoom,
  peakFocusPadding,
  peakFocusZoom,
  worldZoom,
} from "../lib/camera";
import { buildPeakFeatures } from "../map/peakFeatures";
import { createStyle, peakLabelField } from "../map/style";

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

function applyPeakLabelUnits(map: MapLibreMap, units: Units) {
  if (!map.getLayer("peak-labels")) return;
  map.setLayoutProperty("peak-labels", "text-field", peakLabelField(units));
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

interface Props {
  peaks?: Peak[];
  units?: Units;
  onSelect?: (slug: string) => void;
  onOpenPeak?: (slug: string) => void;
}

export default function MapGlobe({
  peaks = [],
  units = "imperial",
  onSelect,
  onOpenPeak,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const onOpenPeakRef = useRef(onOpenPeak);
  const unitsRef = useRef(units);
  unitsRef.current = units;
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onOpenPeakRef.current = onOpenPeak;
  }, [onOpenPeak]);

  useEffect(() => {
    const liveMap = mapRef.current;
    if (!liveMap) return;
    try {
      applyPeakLabelUnits(liveMap, units);
    } catch {
      // The style will apply the latest units once it has loaded.
    }
  }, [units]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stage = container.closest(".home");
    stage?.removeAttribute("data-map");
    setFailed(false);

    let disposed = false;
    let map: MapLibreMap | null = null;
    let ready = false;
    let revealTimer: number | undefined;
    let failTimer: number | undefined;

    function addPeakLayers(liveMap: MapLibreMap) {
      const features = buildPeakFeatures(peaks);

      liveMap.addSource("peaks", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
        cluster: true,
        clusterMaxZoom: 9,
        clusterRadius: 34,
      });

      liveMap.addLayer({
        id: "peak-clusters",
        type: "circle",
        source: "peaks",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": [
            "step",
            ["get", "point_count"],
            "#d9c9a7",
            10,
            "#efdcb8",
            40,
            "#f7eeda",
          ],
          "circle-radius": [
            "step",
            ["get", "point_count"],
            15,
            10,
            19,
            40,
            23,
          ],
          "circle-stroke-width": 1,
          "circle-stroke-color": "rgba(247, 238, 218, 0.5)",
          "circle-opacity": 0.94,
        },
      });

      liveMap.addLayer({
        id: "peak-cluster-count",
        type: "symbol",
        source: "peaks",
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 10,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#05070c" },
      });

      liveMap.addLayer({
        id: "peak-point-halo",
        type: "circle",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "rgba(141, 214, 191, 0.16)",
          "circle-radius": 10,
          "circle-blur": 0.4,
        },
      });

      liveMap.addLayer({
        id: "peak-points",
        type: "circle",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "#f7eeda",
          "circle-radius": 3.5,
          "circle-stroke-width": 1,
          "circle-stroke-color": "#05070c",
        },
      });

      /* A summit marker is deliberately small, but the discovery target should
         not be. This nearly transparent circle sits below the labels and gives
         the pointer a 16 px hit radius around every unclustered peak. */
      liveMap.addLayer({
        id: "peak-hit",
        type: "circle",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "rgba(5, 7, 12, 0.01)",
          "circle-radius": 16,
        },
      });

      liveMap.addLayer({
        id: "peak-labels",
        type: "symbol",
        source: "peaks",
        filter: ["!", ["has", "point_count"]],
        minzoom: 9.5,
        layout: {
          "text-field": peakLabelField(unitsRef.current),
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
          "text-opacity": ["interpolate", ["linear"], ["zoom"], 9.5, 0, 10.5, 0.85],
        },
      });

      function selectPeak(slug: string | undefined, coordinates: [number, number] | undefined) {
        if (coordinates) {
          const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          const center: [number, number] = [coordinates[0], coordinates[1]];
          const zoom = peakFocusZoom(liveMap.getZoom());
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

        if (slug) onSelectRef.current?.(slug);
      }

      function moveToCluster(
        coordinates: [number, number],
        targetZoom: number,
      ) {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        liveMap.stop();
        if (reducedMotion) {
          liveMap.jumpTo({ center: coordinates, zoom: targetZoom });
          return;
        }
        /* `flyTo` turns a flight into an instant jump when its computed
           duration exceeds `maxDuration`; an explicit duration keeps the
           discovery dive animated even when it starts at world zoom. */
        liveMap.flyTo({
          center: coordinates,
          zoom: targetZoom,
          curve: 1.35,
          duration: 1000,
          essential: true,
        });
      }

      liveMap.on("click", (event) => {
        const cluster = liveMap.queryRenderedFeatures(event.point, {
          layers: ["peak-clusters"],
        })[0];
        if (cluster) {
          const clusterId = cluster.properties?.cluster_id as number | undefined;
          const coordinates = (cluster.geometry as { coordinates: [number, number] })
            .coordinates;
          const source = liveMap.getSource("peaks") as GeoJSONSource | undefined;
          if (clusterId === undefined || !source) return;
          const currentZoom = liveMap.getZoom();
          void source
            .getClusterExpansionZoom(clusterId)
            .then((expansionZoom) => {
              moveToCluster(
                coordinates,
                clusterDiscoveryZoom(currentZoom, expansionZoom),
              );
            })
            .catch(() => {
              moveToCluster(
                coordinates,
                clusterDiscoveryZoom(currentZoom, currentZoom + 1),
              );
            });
          return;
        }

        const hits = liveMap.queryRenderedFeatures(event.point, {
          layers: ["peak-hit"],
        });
        let feature = hits[0];
        for (const candidate of hits.slice(1)) {
          const candidateCoordinates = (
            candidate.geometry as { coordinates?: [number, number] } | undefined
          )?.coordinates;
          const featureCoordinates = (
            feature?.geometry as { coordinates?: [number, number] } | undefined
          )?.coordinates;
          if (!candidateCoordinates || !featureCoordinates) continue;
          const candidatePoint = liveMap.project(candidateCoordinates);
          const featurePoint = liveMap.project(featureCoordinates);
          if (
            Math.hypot(
              candidatePoint.x - event.point.x,
              candidatePoint.y - event.point.y,
            ) <
            Math.hypot(
              featurePoint.x - event.point.x,
              featurePoint.y - event.point.y,
            )
          ) {
            feature = candidate;
          }
        }
        if (feature) {
          const coordinates = (feature.geometry as { coordinates?: [number, number] } | undefined)
            ?.coordinates;
          selectPeak(feature.properties?.slug as string | undefined, coordinates);
          return;
        }

        /* A marker wins over its own label inside the forgiving hit area;
           labels still open the full page when clicked away from a marker. */
        const label = liveMap.queryRenderedFeatures(event.point, {
          layers: ["peak-labels"],
        })[0];
        if (!label) return;
        const labelSlug = label.properties?.slug as string | undefined;
        if (labelSlug && onOpenPeakRef.current) {
          onOpenPeakRef.current(labelSlug);
          return;
        }
        const labelCoordinates = (
          label.geometry as { coordinates?: [number, number] } | undefined
        )?.coordinates;
        selectPeak(labelSlug, labelCoordinates);
      });

      for (const layer of ["peak-clusters", "peak-hit", "peak-labels"]) {
        liveMap.on("mouseenter", layer, () => {
          liveMap.getCanvas().style.cursor = "pointer";
        });
        liveMap.on("mouseleave", layer, () => {
          liveMap.getCanvas().style.cursor = "";
        });
      }
    }

    const reveal = () => {
      if (disposed || ready) return;
      ready = true;
      stage?.setAttribute("data-map", "ready");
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
      map = new MapLibreMap({
        container,
        style: createStyle({ globe: true }),
        center: WORLD,
        zoom: worldZoom(container.clientWidth, container.clientHeight),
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
        try {
          addPeakLayers(liveMap);
        } catch (error) {
          console.error("Terrane peak layers", error);
        }
        try {
          applyPeakLabelUnits(liveMap, unitsRef.current);
        } catch {
          // Summit labels are optional; the map remains usable without them.
        }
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
  }, [retryKey, peaks]);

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
