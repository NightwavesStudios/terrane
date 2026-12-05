import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Discover from "../components/Discover";
import Icon from "../components/Icon";
import { PEAKS, getPeak, peakListLabel } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import {
  ACTIVITY_GROUP_COUNTS,
  ACTIVITY_GROUPS,
  ACTIVITY_META,
  activityGroupLabel,
  activityGroupOf,
  activityPlaceSummary,
  loadActivityGroup,
} from "../data/activityPlaces";
import type { ActivityGroupId, ActivityPlace } from "../types/activity";
import { loadCaveSystems, type CaveSystem } from "../lib/caves";
import {
  loadClimbingSpots,
  spotDisciplineSummary,
  type ClimbingSpot,
} from "../lib/climbingSpots";
import { formatAccuracy, formatDistance, formatElevation } from "../lib/format";
import { distanceKm } from "../lib/geo";
import type { PeakArea } from "../lib/peakAreas";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import type { GeoBounds } from "../lib/camera";

const Globe = lazy(() => import("../components/MapGlobe"));

type Selection = { kind: "peak" | "spot" | "cave" | "activity"; slug: string } | null;

interface AreaFocus {
  bounds: GeoBounds;
  label: string;
  count: number;
  token: number;
}

const NO_SPOTS: ClimbingSpot[] = [];
const NO_CAVES: CaveSystem[] = [];
const ALL_ACTIVITY_GROUPS: readonly ActivityGroupId[] = ACTIVITY_GROUPS.map(
  (group) => group.id,
);

const MAP_CATEGORY_IDS = [
  "climbing",
  "caves",
  "summits",
  ...ALL_ACTIVITY_GROUPS,
] as const;

type MapCategory = (typeof MAP_CATEGORY_IDS)[number];

function isActivityCategory(
  category: MapCategory | undefined,
): category is ActivityGroupId {
  return ALL_ACTIVITY_GROUPS.some((group) => group === category);
}

const MAP_LEGEND_CATEGORIES = [
  { id: "climbing", label: "Climbing areas", total: CLIMBING_SPOTS_META.count },
  { id: "caves", label: "Caves", total: CAVES_META.publishedSystems },
  { id: "summits", label: "Summits", total: PEAKS.length },
  ...ACTIVITY_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    total: ACTIVITY_GROUP_COUNTS[group.id],
  })),
] as { id: MapCategory; label: string; total: number }[];

export default function ExplorePage() {
  const [selected, setSelected] = useState<Selection>(null);
  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [spotsLoading, setSpotsLoading] = useState(false);
  const [spotsError, setSpotsError] = useState("");
  const [caves, setCaves] = useState<CaveSystem[] | null>(null);
  const [cavesLoading, setCavesLoading] = useState(false);
  const [cavesError, setCavesError] = useState("");
  const [showPeaks, setShowPeaks] = useState(true);
  const [showSpots, setShowSpots] = useState(true);
  const [showCaves, setShowCaves] = useState(false);
  const [showActivities, setShowActivities] = useState(true);
  const [activityData, setActivityData] = useState<
    Partial<Record<ActivityGroupId, readonly ActivityPlace[]>>
  >({});
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [activityAttempt, setActivityAttempt] = useState(0);
  const [focus, setFocus] = useState<AreaFocus | null>(null);
  const cavesRequested = useRef(false);
  const spotsRequested = useRef(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedCategory = searchParams.get("category");
  const searchRequested = searchParams.has("search");
  const activeCategory = MAP_CATEGORY_IDS.find(
    (category) => category === requestedCategory,
  );
  const activeActivityGroup = isActivityCategory(activeCategory)
    ? activeCategory
    : null;
  const activeGroups = useMemo(
    () =>
      activeActivityGroup
        ? [activeActivityGroup]
        : activeCategory
          ? []
          : ALL_ACTIVITY_GROUPS,
    [activeActivityGroup, activeCategory],
  );
  const { profile, units } = useRecord();
  const { location, status, error, locate } = useUserLocation();

  const requestSpots = useCallback(() => {
    if (spotsRequested.current) return;
    spotsRequested.current = true;
    setSpotsLoading(true);
    setSpotsError("");
    loadClimbingSpots()
      .then(setSpots)
      .catch(() => {
        setSpots(NO_SPOTS);
        setSpotsError("The climbing area layer could not be loaded.");
      })
      .finally(() => setSpotsLoading(false));
  }, []);

  /* A filtered map must not download the 52k-record climbing catalogue just
     because the globe can display it. The category query asks for its own
     layer only; toggling climbing on requests the catalogue on demand. */
  useEffect(() => {
    if (activeCategory === "climbing" || !activeCategory) requestSpots();
  }, [activeCategory, requestSpots]);

  useEffect(() => {
    if (!showActivities) {
      setActivityLoading(false);
      return;
    }
    let cancelled = false;
    setActivityLoading(true);
    setActivityError("");
    Promise.all(
      activeGroups.map((group) =>
        loadActivityGroup(group).then((data) => [group, data.places] as const),
      ),
    )
      .then((entries) => {
        if (cancelled) return;
        setActivityData((current) => {
          const next = { ...current };
          for (const [group, places] of entries) next[group] = places;
          return next;
        });
        setActivityLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setActivityError(
          error instanceof Error
            ? error.message
            : "The outdoor place layers could not load.",
        );
        setActivityLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeGroups, activityAttempt, showActivities]);

  const requestCaves = useCallback(() => {
    if (cavesRequested.current) return;
    cavesRequested.current = true;
    setCavesLoading(true);
    setCavesError("");
    loadCaveSystems()
      .then(setCaves)
      .catch(() => {
        setCaves(NO_CAVES);
        setCavesError("The cave layer could not be loaded.");
      })
      .finally(() => setCavesLoading(false));
  }, []);

  /* A category query is a complete map filter, not just a legend highlight:
     opening it hides the other layers and asks only for the data it needs. */
  useEffect(() => {
    if (!activeCategory) {
      setShowPeaks(true);
      setShowSpots(true);
      setShowCaves(false);
      setShowActivities(true);
      return;
    }
    setShowPeaks(activeCategory === "summits");
    setShowSpots(activeCategory === "climbing");
    setShowCaves(activeCategory === "caves");
    setShowActivities(activeActivityGroup !== null);
    if (activeCategory === "caves") requestCaves();
  }, [activeCategory, activeActivityGroup, requestCaves]);

  function toggleCaves() {
    setShowCaves((current) => !current);
    requestCaves();
  }

  function locateArea(area: PeakArea) {
    setSelected(null);
    setFocus({
      bounds: area.bounds,
      label: area.name,
      count: area.count,
      token: Date.now(),
    });
  }

  /* Whole-degree source points and 0,0 are not placed on the globe, so the
     layer count shows what is actually mapped rather than every record. */
  const mappedRootCount =
    spots === null
      ? null
      : spots.filter(
          (spot) =>
            spot.parentKey === null && spot.coordinateQuality === "mapped",
        ).length;
  const spotsBySlug = useMemo(
    () => new Map((spots ?? []).map((spot) => [spot.slug, spot])),
    [spots],
  );
  const cavesBySlug = useMemo(
    () => new Map((caves ?? []).map((cave) => [cave.slug, cave])),
    [caves],
  );
  const selectedPeak =
    selected?.kind === "peak" ? getPeak(selected.slug) : undefined;
  const selectedSpot =
    selected?.kind === "spot" ? spotsBySlug.get(selected.slug) : undefined;
  const selectedCave =
    selected?.kind === "cave" ? cavesBySlug.get(selected.slug) : undefined;
  const activityPlaces = useMemo(
    () => Object.values(activityData).flatMap((places) => places ?? []),
    [activityData],
  );
  const selectedActivity =
    selected?.kind === "activity"
      ? activityPlaces.find((place) => place.slug === selected.slug)
      : undefined;
  const logTarget = selectedPeak ? `/log?peak=${selectedPeak.slug}` : "/log";
  const logHref = profile
    ? logTarget
    : `/signin?returnTo=${encodeURIComponent(logTarget)}`;

  function awayFrom(lat: number | null, lon: number | null): string {
    if (!location || lat === null || lon === null) return "";
    return `${formatDistance(
      distanceKm(location.lat, location.lon, lat, lon),
      units,
    )} away`;
  }

  return (
    <section
      className="home"
      aria-label="Terrane globe, summits, climbing areas, caves and outdoor places"
    >
      <Suspense fallback={<div className="globe" aria-hidden="true" />}>
        <Globe
          peaks={PEAKS}
          spots={spots ?? NO_SPOTS}
          caves={caves ?? NO_CAVES}
          activities={activityData}
          activeActivityGroups={activeGroups}
          showPeaks={showPeaks}
          showSpots={showSpots}
          showCaves={showCaves}
          showActivities={showActivities}
          focus={focus}
          location={location}
          units={units}
          onSelect={(kind, slug) => {
            setFocus(null);
            setSelected({ kind, slug });
          }}
          onOpenPeak={(slug) => navigate(`/peaks/${slug}`)}
        />
      </Suspense>
      <div className="globe-veil" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="map-tools">
        <button
          type="button"
          className="search-open location-toggle"
          onClick={locate}
          disabled={status === "locating"}
          aria-label={
            location ? "Update my current location" : "Show my current location"
          }
          title="Use this browser's location for this session only"
        >
          <Icon name="compass" size={15} />
          <span className="search-open-label">
            {status === "locating"
              ? "Locating…"
              : location
                ? "You are here"
                : "Locate me"}
          </span>
          {location ? (
            <span className="spot-toggle__count">
              {formatAccuracy(location.accuracyM, units) || "GPS"}
            </span>
          ) : null}
        </button>
        {error ? (
          <p className="location-note" role="alert">
            {error}{" "}
            <button
              type="button"
              className="location-note__retry"
              onClick={locate}
            >
              Try again
            </button>
          </p>
        ) : null}
        <Discover
          spots={spots}
          caves={caves}
          onRequestCaves={requestCaves}
          onLocate={locateArea}
          initialOpen={searchRequested}
          onClose={() => {
            if (!searchRequested) return;
            const next = new URLSearchParams(searchParams);
            next.delete("search");
            setSearchParams(next, { replace: true });
          }}
        />
        <button
          type="button"
          className="search-open spot-toggle"
          aria-pressed={showPeaks}
          onClick={() => setShowPeaks((current) => !current)}
        >
          <Icon name="peak" size={15} />
          <span className="search-open-label">
            {showPeaks ? "Summits on" : "Summits off"}
          </span>
          <span className="spot-toggle__count">
            {PEAKS.length.toLocaleString("en-US")}
          </span>
        </button>
        <button
          type="button"
          className="search-open spot-toggle"
          aria-pressed={showSpots}
          onClick={() => {
            setShowSpots((current) => !current);
            requestSpots();
          }}
          title="Top-level climbing areas with a usable source coordinate"
        >
          <Icon name="crag" size={15} />
          <span className="search-open-label">
            {showSpots ? "Climbing areas on" : "Climbing areas off"}
          </span>
          <span className="spot-toggle__count">
            {mappedRootCount === null
              ? "…"
              : mappedRootCount.toLocaleString("en-US")}
          </span>
        </button>
        <button
          type="button"
          className="search-open spot-toggle activity-toggle"
          aria-pressed={showActivities}
          onClick={() => setShowActivities((current) => !current)}
          title="Sourced category layers for water sports, trails, wheels and via ferrata"
        >
          <Icon name="pin" size={15} />
          <span className="search-open-label">
            {activeActivityGroup
              ? `${activityGroupLabel(activeActivityGroup)} ${showActivities ? "on" : "off"}`
              : showActivities
                ? "Outdoor places on"
                : "Outdoor places off"}
          </span>
          <span className="spot-toggle__count">
            {(activeActivityGroup
              ? ACTIVITY_GROUP_COUNTS[activeActivityGroup]
              : ACTIVITY_META.count
            ).toLocaleString("en-US")}
          </span>
        </button>
        <div className="activity-legend" role="group" aria-label="Outdoor place categories">
          <span className="eyebrow">Globe categories</span>
          <Link
            to="/explore"
            className={`activity-legend__item${activeCategory ? "" : " is-active"}`}
          >
            <span className="activity-legend__all" aria-hidden="true" />
            All outdoor places
            <small>{ACTIVITY_META.count.toLocaleString("en-US")}</small>
          </Link>
          {MAP_LEGEND_CATEGORIES.map((category) => (
            <Link
              key={category.id}
              to={`/explore?category=${category.id}`}
              className={`activity-legend__item activity-legend__item--${category.id}${
                activeCategory === category.id ? " is-active" : ""
              }`}
            >
              <span className="activity-legend__dot" aria-hidden="true" />
              {category.label}
              <small>{category.total.toLocaleString("en-US")}</small>
            </Link>
          ))}
        </div>
        {activityLoading ? (
          <p className="map-data-status" role="status">
            Loading {activeActivityGroup ? activityGroupLabel(activeActivityGroup).toLowerCase() : "all outdoor place categories"}…
          </p>
        ) : null}
        {activityError ? (
          <p className="map-data-status map-data-status--error" role="alert">
            {activityError}{" "}
            <button
              type="button"
              className="location-note__retry"
              onClick={() => setActivityAttempt((current) => current + 1)}
            >
              Try again
            </button>
          </p>
        ) : null}
        {spotsLoading ? (
          <p className="map-data-status" role="status">
            Loading climbing areas…
          </p>
        ) : null}
        {spotsError ? (
          <p className="map-data-status map-data-status--error" role="alert">
            {spotsError}{" "}
            <button
              type="button"
              className="location-note__retry"
              onClick={() => {
                spotsRequested.current = false;
                requestSpots();
              }}
            >
              Try again
            </button>
          </p>
        ) : null}
        {cavesLoading ? (
          <p className="map-data-status" role="status">
            Loading caves…
          </p>
        ) : null}
        {cavesError ? (
          <p className="map-data-status map-data-status--error" role="alert">
            {cavesError}{" "}
            <button
              type="button"
              className="location-note__retry"
              onClick={() => {
                cavesRequested.current = false;
                requestCaves();
              }}
            >
              Try again
            </button>
          </p>
        ) : null}
        <button
          type="button"
          className="search-open spot-toggle cave-toggle"
          aria-pressed={showCaves}
          onClick={toggleCaves}
        >
          <Icon name="pin" size={15} />
          <span className="search-open-label">
            {showCaves ? "Caves on" : "Caves off"}
          </span>
          <span className="spot-toggle__count">
            {caves === null
              ? "…"
              : caves.length.toLocaleString("en-US")}
          </span>
        </button>
      </div>

      <div
        className="explore-meta"
        aria-label={`${PEAKS.length.toLocaleString("en-US")} summits, ${CLIMBING_SPOTS_META.count} climbing areas and ${CAVES_META.publishedSystems} caves`}
      >
        <Link to="/explore?category=summits">
          <strong>{PEAKS.length.toLocaleString("en-US")}</strong> summits
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/explore?category=climbing">
          <strong>{CLIMBING_SPOTS_META.count.toLocaleString("en-US")}</strong>{" "}
          climbing areas
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/explore?category=caves">
          <strong>{CAVES_META.publishedSystems.toLocaleString("en-US")}</strong>{" "}
          caves
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/activities/water">
          <strong>{ACTIVITY_META.count.toLocaleString("en-US")}</strong>{" "}
          outdoor places
        </Link>
      </div>

      {focus ? (
        <aside
          className="globe-preview"
          aria-label={`${focus.label} mountain range`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setFocus(null)}
            aria-label="Close range preview"
          >
            ×
          </button>
          <p className="eyebrow">Mountain range</p>
          <h2>{focus.label}</h2>
          <p className="globe-preview__meta">
            {focus.count} mapped peaks in this catalogue. This range has no
            page, so the globe is the record.
          </p>
        </aside>
      ) : null}

      {selectedSpot ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedSpot.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close spot preview"
          >
            ×
          </button>
          <p className="eyebrow">
            {selectedSpot.kind === "boulder_area"
              ? "Bouldering area"
              : selectedSpot.kind === "crag"
                ? "Crag"
                : "Climbing area"}{" "}
            · {selectedSpot.country}
          </p>
          <h2>{selectedSpot.name}</h2>
          <p className="globe-preview__meta">
            {[
              spotDisciplineSummary(selectedSpot, 2) || "Style not recorded",
              selectedSpot.region,
              selectedSpot.coordinateQuality === "mapped"
                ? awayFrom(selectedSpot.lat, selectedSpot.lon)
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/places/${selectedSpot.slug}`} className="button">
              View place
            </Link>
          </div>
        </aside>
      ) : null}

      {selectedCave ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedCave.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close cave preview"
          >
            ×
          </button>
          <p className="eyebrow">Cave · {selectedCave.country}</p>
          <h2>{selectedCave.name}</h2>
          <p className="globe-preview__meta">
            {[
              selectedCave.entrances.length === 1
                ? "1 mapped entrance"
                : `${selectedCave.entrances.length} mapped entrances`,
              awayFrom(selectedCave.lat, selectedCave.lon),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/caves/${selectedCave.slug}`} className="button">
              View cave
            </Link>
          </div>
        </aside>
      ) : null}

      {selectedActivity ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedActivity.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close outdoor place preview"
          >
            ×
          </button>
          <p className="eyebrow">
            {activityGroupLabel(activityGroupOf(selectedActivity))} ·{" "}
            {selectedActivity.country}
          </p>
          <h2>{selectedActivity.name}</h2>
          <p className="globe-preview__meta">
            {activityPlaceSummary(selectedActivity)}
            {selectedActivity.region ? ` · ${selectedActivity.region}` : ""}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/activities/${selectedActivity.slug}`} className="button">
              View place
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
