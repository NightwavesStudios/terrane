import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Discover from "../components/Discover";
import Icon from "../components/Icon";
import { LISTS, PEAKS, getPeak, peakListLabel } from "../data/lists";
import {
  DISCOVERY_FAMILIES,
  WHITE_MOUNTAINS_PLACES,
  WHITE_MOUNTAINS_REGION,
  categoryLabel,
  kindLabel,
  placeKind,
  familyBounds,
  getPlace,
  placesInFamily,
} from "../data/whiteMountains";
import { formatElevation } from "../lib/format";
import { useRecord } from "../state/RecordContext";
import type { MapFocusRequest } from "../components/MapGlobe";

const Globe = lazy(() => import("../components/MapGlobe"));

const LAYER_MODES = [
  { id: "all", label: "All" },
  { id: "peaks", label: "Summits" },
  { id: "places", label: "Places" },
] as const;

type LayerMode = (typeof LAYER_MODES)[number]["id"];

type Selection = { kind: "peak" | "place"; slug: string } | null;

export default function ExplorePage() {
  const [layerMode, setLayerMode] = useState<LayerMode>("all");
  const [selected, setSelected] = useState<Selection>(null);
  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(null);
  const [searchParams] = useSearchParams();
  const regionParam = searchParams.get("region");
  const placeParam = searchParams.get("place");
  const familyParam = searchParams.get("family");
  const activeFamily =
    DISCOVERY_FAMILIES.find((family) => family.id === familyParam) ?? null;
  const navigate = useNavigate();
  const { profile, units } = useRecord();

  const selectedPeak =
    selected?.kind === "peak" ? getPeak(selected.slug) : undefined;
  const selectedPlace =
    selected?.kind === "place" ? getPlace(selected.slug) : undefined;
  const logTarget = selectedPeak ? `/log?peak=${selectedPeak.slug}` : "/log";
  const logHref = profile
    ? logTarget
    : `/signin?returnTo=${encodeURIComponent(logTarget)}`;

  useEffect(() => {
    if (placeParam || activeFamily) return;
    if (regionParam !== WHITE_MOUNTAINS_REGION.slug) return;
    setFocusRequest({
      id: Date.now(),
      bounds: WHITE_MOUNTAINS_REGION.bounds,
      memberCount: WHITE_MOUNTAINS_PLACES.length,
    });
    setLayerMode("all");
  }, [regionParam, placeParam, activeFamily]);

  /* A family link from the place index fits that family, not the whole pilot. */
  useEffect(() => {
    if (placeParam || !activeFamily) return;
    const bounds = familyBounds(activeFamily.id);
    if (!bounds) return;
    setFocusRequest({
      id: Date.now(),
      bounds,
      memberCount: placesInFamily(activeFamily.id).length,
    });
    setLayerMode("places");
    setSelected(null);
  }, [activeFamily, placeParam]);

  /* A place link from the index or a place page opens the map on that point. */
  useEffect(() => {
    if (!placeParam) return;
    const place = getPlace(placeParam);
    if (!place) return;
    setFocusRequest({
      id: Date.now(),
      place: { lat: place.lat, lon: place.lon },
    });
    setLayerMode("all");
    setSelected({ kind: "place", slug: place.slug });
  }, [placeParam]);

  function focusWhiteMountains() {
    setFocusRequest({
      id: Date.now(),
      bounds: WHITE_MOUNTAINS_REGION.bounds,
      memberCount: WHITE_MOUNTAINS_PLACES.length,
    });
    setLayerMode("all");
    setSelected(null);
  }

  return (
    <section className="home" aria-label="Terrane globe and discoveries">
      <Suspense fallback={<div className="globe" aria-hidden="true" />}>
        <Globe
          peaks={PEAKS}
          places={WHITE_MOUNTAINS_PLACES}
          units={units}
          showPeaks={layerMode !== "places"}
          showPlaces={layerMode !== "peaks"}
          focusRequest={focusRequest}
          onSelect={(slug) => setSelected({ kind: "peak", slug })}
          onSelectPlace={(slug) => setSelected({ kind: "place", slug })}
          onOpenPeak={(slug) => navigate(`/peaks/${slug}`)}
          onOpenPlace={(slug) => navigate(`/places/${slug}`)}
        />
      </Suspense>
      <div className="globe-veil" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="map-tools">
        <div className="map-layers" role="group" aria-label="Map layers">
          {LAYER_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className={`map-layers__button${layerMode === mode.id ? " is-active" : ""}`}
              aria-pressed={layerMode === mode.id}
              onClick={() => setLayerMode(mode.id)}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="area-focus"
          onClick={focusWhiteMountains}
          aria-label={`Focus the map on the White Mountains, ${WHITE_MOUNTAINS_PLACES.length} discovery places`}
        >
          <span className="area-focus__text">
            <strong>White Mountains</strong>
            <small>
              {WHITE_MOUNTAINS_PLACES.length} places · New Hampshire
            </small>
          </span>
          <Icon name="arrow" size={14} />
        </button>

        <Discover />
      </div>

      <div
        className="explore-meta"
        aria-label={`${LISTS.length} lists, ${PEAKS.length} peaks and ${WHITE_MOUNTAINS_PLACES.length} discovery places`}
      >
        <Link to="/lists">
          <strong>{LISTS.length}</strong> lists
        </Link>
        <span aria-hidden="true">/</span>
        <span>
          <strong>{PEAKS.length}</strong> peaks
        </span>
        <span aria-hidden="true">/</span>
        <Link to="/places">
          <strong>{WHITE_MOUNTAINS_PLACES.length}</strong> places
        </Link>
      </div>

      {selectedPlace ? (
        <aside
          className="globe-preview globe-preview--place"
          aria-label={`${selectedPlace.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close place preview"
          >
            ×
          </button>
          <p className="eyebrow">
            {categoryLabel(selectedPlace.category)} ·{" "}
            {kindLabel(placeKind(selectedPlace))}
          </p>
          <h2>{selectedPlace.name}</h2>
          <p className="globe-preview__summary">{selectedPlace.summary}</p>
          <p className="globe-preview__meta">{selectedPlace.access}</p>
          <div className="globe-preview__actions">
            <Link to={`/places/${selectedPlace.slug}`} className="button">
              Open place
            </Link>
          </div>
        </aside>
      ) : null}

      {selectedPeak ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedPeak.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close peak preview"
          >
            ×
          </button>
          <p className="eyebrow">
            {peakListLabel(selectedPeak)} · #{selectedPeak.rank}
          </p>
          <h2>{selectedPeak.name}</h2>
          <p className="globe-preview__meta">
            {formatElevation(
              selectedPeak.elevationM,
              units,
              selectedPeak.elevationFt,
            )}{" "}
            · {selectedPeak.range}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/peaks/${selectedPeak.slug}`} className="button">
              View peak
            </Link>
            <Link to={logHref} className="button button--bright">
              <Icon name="plus" size={15} /> Log climb
            </Link>
          </div>
        </aside>
      ) : null}
    </section>
  );
}
