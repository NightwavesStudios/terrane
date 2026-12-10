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
import {
  PEAK_RECORDS,
  getPeakRecord,
  peakListLabel,
} from "../data/catalogue";
import {
  CATALOGUE_COUNTS,
  catalogueDisciplineCount,
  catalogueVerifiedGroupCount,
} from "../lib/catalogueCounts";
import {
  activityDisciplineOptions,
  activityGroupLabel,
  activityGroupOf,
  activityPlaceSummary,
  loadActivityMapGroup,
} from "../data/activityPlaces";
import {
  ACTIVITY_GROUPS,
  ACTIVITY_GROUP_DEFINITIONS,
  activityDisciplineFor,
  type ActivityGroupId,
  type ActivityId,
  type ActivityMapPlace,
} from "../types/activity";
import { loadCaveSystems, type CaveSystem } from "../lib/caves";
import {
  activityLabel,
  areaCounts,
  SPOT_DISCIPLINE_TO_ACTIVITY,
} from "../lib/climbingActivities";
import {
  CLIMBING_LAYER_COLORS,
  CLIMBING_MARKER_COLORS,
  CLIMBING_MARKER_DISCIPLINES,
} from "../lib/spotMarker";
import { loadAlpineObjectives, type AlpineObjective } from "../lib/alpine";
import { loadFerrataRoutes, type FerrataRoute } from "../lib/ferrata";
import {
  loadClimbingSpots,
  mapPointSpots,
  spotDisciplineSummary,
  type ClimbingSpot,
  type SpotDiscipline,
} from "../lib/climbingSpots";
import {
  PEAK_ACTIVITY_DISCIPLINE,
  peakActivityId,
  peakActivityLabel,
} from "../lib/peakActivity";
import { formatAccuracy, formatDistance, formatElevation } from "../lib/format";
import { distanceKm } from "../lib/geo";
import {
  loadTrails,
  type TrailCatalogue,
  type TrailGeometry,
  type TrailRoute,
} from "../lib/activityTrails";
import type { PeakArea } from "../lib/peakAreas";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import type { GeoBounds } from "../lib/camera";

const Globe = lazy(() => import("../components/MapGlobe"));

type Selection = {
  kind: "peak" | "spot" | "cave" | "activity" | "route";
  slug: string;
} | null;

interface AreaFocus {
  bounds: GeoBounds;
  label: string;
  count: number;
  token: number;
}

const NO_SPOTS: ClimbingSpot[] = [];
const NO_CAVES: CaveSystem[] = [];
const NO_TRAILS: TrailGeometry[] = [];
const NO_ROUTES: TrailRoute[] = [];
const ALL_ACTIVITY_GROUPS: readonly ActivityGroupId[] = ACTIVITY_GROUPS;

/* Caves are one layer with two visible disciplines. Other public-access caves
   keep their own hidden discipline: they stay in All until a source pass says
   they are a show cave or a guided cave. */
const CAVE_DISCIPLINE: Partial<Record<CaveSystem["auditClass"], ActivityId>> = {
  verified_destination: "show-caves",
  verified_cave: "public-access-caves",
  guided_caving: "guided-caving",
};

/* Climbing spots carry source styles, not the activity catalogue's ids. This
   bridge lets a discipline toggle filter the verified spot layer. */

const ACTIVITY_TO_SPOT_DISCIPLINES: Partial<Record<ActivityId, SpotDiscipline[]>> = {};
for (const [spotDiscipline, activity] of Object.entries(
  SPOT_DISCIPLINE_TO_ACTIVITY,
) as [SpotDiscipline, ActivityId][]) {
  const list = ACTIVITY_TO_SPOT_DISCIPLINES[activity] ?? [];
  list.push(spotDiscipline);
  ACTIVITY_TO_SPOT_DISCIPLINES[activity] = list;
}

const CLIMBING_SPOT_DISCIPLINES = activityDisciplineOptions("climbing").filter(
  (discipline) => discipline.id !== "via-ferrata",
);

const ALL_PLACE_COUNT = CATALOGUE_COUNTS.total;
const NO_FERRATA: readonly FerrataRoute[] = [];
const NO_ALPINE: readonly AlpineObjective[] = [];

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * The four marker colours. A split marker shows how much of a place each
 * discipline holds, so the legend names the colours the map draws in.
 */
function ClimbingMarkerLegend() {
  return (
    <div className="climbing-legend" role="group" aria-label="Map marker colours">
      <span className="climbing-legend__title">Marker colours</span>
      <ul className="climbing-legend__list">
        {CLIMBING_MARKER_DISCIPLINES.map((discipline) => (
          <li key={discipline}>
            <span
              className="climbing-legend__dot"
              style={{ background: CLIMBING_MARKER_COLORS[discipline] }}
              aria-hidden="true"
            />
            {activityLabel(discipline)}
          </li>
        ))}
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: CLIMBING_LAYER_COLORS.ferrata }}
            aria-hidden="true"
          />
          {activityLabel("via-ferrata")}
        </li>
        <li>
          <span
            className="climbing-legend__dot"
            style={{ background: CLIMBING_LAYER_COLORS.alpine }}
            aria-hidden="true"
          />
          {activityLabel("alpine-climbing")}
        </li>
      </ul>
      <p className="climbing-legend__note">
        One discipline is one solid dot. More than one is drawn split, in the
        same shares as that place's own pie. Ferrata routes and alpine
        objectives are always a single point of their own.
      </p>
    </div>
  );
}

export default function ExplorePage() {
  const [selected, setSelected] = useState<Selection>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [spotsLoading, setSpotsLoading] = useState(false);
  const [spotsError, setSpotsError] = useState("");
  const [caves, setCaves] = useState<CaveSystem[] | null>(null);
  const [cavesLoading, setCavesLoading] = useState(false);
  const [cavesError, setCavesError] = useState("");
  const [visibleGroups, setVisibleGroups] = useState<Set<ActivityGroupId>>(
    () => new Set(ALL_ACTIVITY_GROUPS),
  );
  const [expandedGroup, setExpandedGroup] = useState<ActivityGroupId | null>(
    null,
  );
  const [hiddenDisciplines, setHiddenDisciplines] = useState<Set<ActivityId>>(
    () => new Set(),
  );
  const [activityData, setActivityData] = useState<
    Partial<Record<ActivityGroupId, readonly ActivityMapPlace[]>>
  >({});
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [activityAttempt, setActivityAttempt] = useState(0);
  const [trailCatalogue, setTrailCatalogue] = useState<TrailCatalogue | null>(null);
  const activityFilterCache = useRef(
    new Map<
      ActivityGroupId,
      {
        places: readonly ActivityMapPlace[];
        hiddenKey: string;
        filtered: readonly ActivityMapPlace[];
      }
    >(),
  );
  const [focus, setFocus] = useState<AreaFocus | null>(null);
  const [ferrata, setFerrata] = useState<FerrataRoute[] | null>(null);
  const [alpine, setAlpine] = useState<AlpineObjective[] | null>(null);
  const cavesRequested = useRef(false);
  const climbingCatalogueRequested = useRef(false);
  const spotsRequested = useRef(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedCategory = searchParams.get("category");
  const searchRequested = searchParams.has("search");
  const activeCategory = ACTIVITY_GROUPS.find(
    (category) => category === requestedCategory,
  );
  const { units } = useRecord();
  const { location, status, error, locate } = useUserLocation();

  /* A category link from another page is a starting filter, not permanent
     state. Once it is applied, the panel toggles are the source of truth. */
  useEffect(() => {
    if (!activeCategory) return;
    setVisibleGroups(new Set([activeCategory]));
    setExpandedGroup(activeCategory);
    setHiddenDisciplines(new Set());
    setLayersOpen(true);
  }, [activeCategory]);

  const visibleActivityGroups = useMemo(
    () => ACTIVITY_GROUPS.filter((group) => visibleGroups.has(group)),
    [visibleGroups],
  );
  const allSelected =
    visibleGroups.size === ALL_ACTIVITY_GROUPS.length &&
    hiddenDisciplines.size === 0;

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

  /* A hidden category does not download its activity bundle. The unfiltered
     globe still asks for climbing spots and caves because its Climbing and
     Caving categories are on. */
  useEffect(() => {
    if (visibleGroups.has("climbing")) requestSpots();
  }, [requestSpots, visibleGroups]);

  /* Both catalogue layers are one download behind the Climbing group. They
     keep their own points and counts, and never merge into a crag row. */
  const requestClimbingCatalogue = useCallback(() => {
    if (climbingCatalogueRequested.current) return;
    climbingCatalogueRequested.current = true;
    Promise.all([loadFerrataRoutes(), loadAlpineObjectives()])
      .then(([routes, objectives]) => {
        setFerrata(routes);
        setAlpine(objectives);
      })
      .catch(() => {
        setFerrata([]);
        setAlpine([]);
      });
  }, []);

  useEffect(() => {
    if (visibleGroups.has("climbing")) requestClimbingCatalogue();
  }, [requestClimbingCatalogue, visibleGroups]);

  useEffect(() => {
    let cancelled = false;
    loadTrails()
      .then((data) => {
        if (!cancelled) setTrailCatalogue(data);
      })
      .catch(() => {
        /* Trail lines are an enhancement; the point catalogue still works. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!visibleActivityGroups.length) {
      setActivityLoading(false);
      return;
    }
    let cancelled = false;
    setActivityLoading(true);
    setActivityError("");
    Promise.all(
      visibleActivityGroups.map((group) =>
        loadActivityMapGroup(group).then((places) => [group, places] as const),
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
  }, [activityAttempt, visibleActivityGroups]);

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

  useEffect(() => {
    if (visibleGroups.has("caving")) requestCaves();
  }, [requestCaves, visibleGroups]);

  /* The map and every count beside its labels use the same list: only a place
     that owns a map point. A section keeps its page, not a marker or a count. */
  const mapSpots = useMemo(
    () => mapPointSpots(spots ?? NO_SPOTS),
    [spots],
  );

  /* One count per activity, from the map's own rows and one fold rule. */
  const spotActivityCounts = useMemo(() => areaCounts(mapSpots), [mapSpots]);

  function disciplineTotal(
    group: ActivityGroupId,
    discipline: ActivityId,
  ): number | null {
    if (group === "climbing") {
      if (discipline === "via-ferrata") {
        return ferrata === null ? null : ferrata.length;
      }
      if (discipline === "alpine-climbing") {
        return alpine === null ? null : alpine.length;
      }
      if (spots === null) return null;
      return spotActivityCounts.get(discipline) ?? 0;
    }
    return catalogueDisciplineCount(group, discipline);
  }

  const visibleSpotDisciplines = useMemo(() => {
    if (!visibleGroups.has("climbing")) return [] as SpotDiscipline[];
    const allVisible = CLIMBING_SPOT_DISCIPLINES.every(
      (discipline) => !hiddenDisciplines.has(discipline.id),
    );
    if (allVisible) return null;
    return CLIMBING_SPOT_DISCIPLINES.filter(
      (discipline) => !hiddenDisciplines.has(discipline.id),
    ).flatMap((discipline) => ACTIVITY_TO_SPOT_DISCIPLINES[discipline.id] ?? []);
  }, [hiddenDisciplines, visibleGroups]);

  const showSpots =
    visibleGroups.has("climbing") &&
    (visibleSpotDisciplines === null || visibleSpotDisciplines.length > 0);
  const showFerrata =
    visibleGroups.has("climbing") &&
    !hiddenDisciplines.has("via-ferrata") &&
    (ferrata?.length ?? 0) > 0;
  const showAlpine =
    visibleGroups.has("climbing") &&
    !hiddenDisciplines.has("alpine-climbing") &&
    (alpine?.length ?? 0) > 0;
  const mapPeaks = useMemo(
    () =>
      PEAK_RECORDS.filter((peak) => {
        const activity = peakActivityId(peak);
        /* An identity record has no discipline to hide, so only the category
           toggle controls it. A peak activity follows its own discipline. */
        if (activity === null) return true;
        return !hiddenDisciplines.has(PEAK_ACTIVITY_DISCIPLINE[activity]);
      }),
    [hiddenDisciplines],
  );
  const showPeaks =
    visibleGroups.has("mountains-trails") && mapPeaks.length > 0;
  const mapCaves = useMemo(
    () =>
      (caves ?? NO_CAVES).filter((cave) => {
        const discipline = CAVE_DISCIPLINE[cave.auditClass];
        return !discipline || !hiddenDisciplines.has(discipline);
      }),
    [caves, hiddenDisciplines],
  );
  const showCaves = visibleGroups.has("caving") && mapCaves.length > 0;

  const mapActivityData = useMemo(() => {
    const next: Partial<Record<ActivityGroupId, readonly ActivityMapPlace[]>> = {};
    const cache = activityFilterCache.current;
    for (const group of visibleActivityGroups) {
      const places = activityData[group];
      if (!places) continue;
      /* Only a discipline in this category can change its points. Keeping the
         previous array for every other category avoids re-uploading all 23k
         activity features on each toggle. */
      const hiddenKey = activityDisciplineOptions(group)
        .filter((discipline) => hiddenDisciplines.has(discipline.id))
        .map((discipline) => discipline.id)
        .join("|");
      const cacheKey = hiddenKey;
      const cached = cache.get(group);
      if (cached?.places === places && cached.hiddenKey === cacheKey) {
        next[group] = cached.filtered;
        continue;
      }
      const filtered = places.filter((place) =>
        place.activities.some(
          (activity) => !hiddenDisciplines.has(activityDisciplineFor(activity)),
        ),
      );
      cache.set(group, { places, hiddenKey: cacheKey, filtered });
      next[group] = filtered;
    }
    return next;
  }, [
    activityData,
    hiddenDisciplines,
    visibleActivityGroups,
  ]);

  function clearCategoryParam() {
    if (!searchParams.has("category")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("category");
    setSearchParams(next, { replace: true });
  }

  function toggleGroup(group: ActivityGroupId) {
    clearCategoryParam();
    setVisibleGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) {
        next.delete(group);
      } else {
        next.add(group);
      }
      return next;
    });
    if (!visibleGroups.has(group)) {
      setHiddenDisciplines((current) => {
        const next = new Set(current);
        for (const discipline of activityDisciplineOptions(group)) {
          next.delete(discipline.id);
        }
        return next;
      });
    }
  }

  function toggleDiscipline(group: ActivityGroupId, discipline: ActivityId) {
    clearCategoryParam();
    /* An off category shows every discipline as off. Clicking one should turn
       that discipline on and bring its category back, not hide it. */
    if (!visibleGroups.has(group)) {
      setVisibleGroups((current) => new Set(current).add(group));
      setHiddenDisciplines((current) => {
        const next = new Set(current);
        next.delete(discipline);
        return next;
      });
      return;
    }
    setHiddenDisciplines((current) => {
      const next = new Set(current);
      if (next.has(discipline)) next.delete(discipline);
      else next.add(discipline);
      return next;
    });
  }

  function selectAll() {
    clearCategoryParam();
    setVisibleGroups(new Set(ALL_ACTIVITY_GROUPS));
    setHiddenDisciplines(new Set());
    setExpandedGroup(null);
  }

  function unselectAll() {
    clearCategoryParam();
    setVisibleGroups(new Set());
    setHiddenDisciplines(new Set());
    setExpandedGroup(null);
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

  const spotsBySlug = useMemo(
    () => new Map(mapSpots.map((spot) => [spot.slug, spot])),
    [mapSpots],
  );
  const cavesBySlug = useMemo(
    () => new Map((caves ?? []).map((cave) => [cave.slug, cave])),
    [caves],
  );
  const selectedPeak =
    selected?.kind === "peak" ? getPeakRecord(selected.slug) : undefined;
  const selectedSpot =
    selected?.kind === "spot" ? spotsBySlug.get(selected.slug) : undefined;
  const selectedCave =
    selected?.kind === "cave" ? cavesBySlug.get(selected.slug) : undefined;
  const activityPlaces = useMemo(
    () => Object.values(activityData).flatMap((places) => places ?? []),
    [activityData],
  );
  const climbingAreaCount = CATALOGUE_COUNTS.climbing;
  const caveCount = CATALOGUE_COUNTS.cave;
  const activityCount = CATALOGUE_COUNTS.activity;
  const selectedActivity =
    selected?.kind === "activity"
      ? activityPlaces.find((place) => place.slug === selected.slug)
      : undefined;
  const selectedRoute =
    selected?.kind === "route"
      ? trailCatalogue?.routes.find((route) => route.slug === selected.slug)
      : undefined;
  const selectedTrail =
    selected?.kind === "activity"
      ? trailCatalogue?.trails.find((trail) => trail.slug === selected.slug)
      : undefined;
  const mapTrails = useMemo(() => {
    if (!trailCatalogue) return NO_TRAILS;
    return trailCatalogue.trails.filter(
      (trail) =>
        visibleGroups.has(trail.group) &&
        trail.activities.some(
          (activity) => !hiddenDisciplines.has(activityDisciplineFor(activity)),
        ),
    );
  }, [hiddenDisciplines, trailCatalogue, visibleGroups]);
  const mapRoutes = useMemo(() => {
    if (!trailCatalogue || !visibleGroups.has("mountains-trails")) {
      return NO_ROUTES;
    }
    if (hiddenDisciplines.has("hiking") && hiddenDisciplines.has("backpacking")) {
      return NO_ROUTES;
    }
    return trailCatalogue.routes;
  }, [hiddenDisciplines, trailCatalogue, visibleGroups]);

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
          peaks={mapPeaks}
          spots={mapSpots}
          ferrata={ferrata ?? NO_FERRATA}
          alpine={alpine ?? NO_ALPINE}
          showFerrata={showFerrata}
          showAlpine={showAlpine}
          caves={mapCaves}
          activities={mapActivityData}
          trails={mapTrails}
          routes={mapRoutes}
          activeActivityGroups={visibleActivityGroups}
          showPeaks={showPeaks}
          showSpots={showSpots}
          showCaves={showCaves}
          showActivities={visibleActivityGroups.length > 0}
          visibleSpotDisciplines={visibleSpotDisciplines}
          focus={focus}
          location={location}
          units={units}
          onSelect={(kind, slug) => {
            setFocus(null);
            setSelected({ kind, slug });
          }}
          onOpenPeak={(slug) => navigate(`/peaks/${slug}`)}
          onOpenFerrata={(slug) => navigate(`/ferrata/${slug}`)}
          onOpenAlpine={(slug) => navigate(`/alpine/${slug}`)}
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
        <button
          type="button"
          className="search-open globe-layers-toggle"
          aria-expanded={layersOpen}
          aria-controls="globe-layers"
          onClick={() => setLayersOpen((current) => !current)}
        >
          <Icon name="layers" size={15} />
          <span className="search-open-label">Layers</span>
          <span className="spot-toggle__count">
            {visibleGroups.size}/{ACTIVITY_GROUP_DEFINITIONS.length}
          </span>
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
        <div
          id="globe-layers"
          className={`activity-legend globe-categories${layersOpen ? " is-open" : ""}`}
          role="group"
          aria-label="Map layers"
        >
          <div className="globe-categories__head">
            <div className="globe-categories__heading">
              <span className="eyebrow">Map layers</span>
              <span className="globe-categories__summary">
                {visibleGroups.size}/{ACTIVITY_GROUP_DEFINITIONS.length} categories
              </span>
            </div>
            <div
              className="globe-categories__actions"
              role="group"
              aria-label="Bulk layer controls"
            >
              <button
                type="button"
                className="globe-categories__action"
                onClick={selectAll}
                disabled={allSelected}
              >
                Select all
              </button>
              <button
                type="button"
                className="globe-categories__action"
                onClick={unselectAll}
                disabled={visibleGroups.size === 0}
              >
                Unselect all
              </button>
            </div>
            <div className="globe-categories__all">
              <span className="activity-legend__all" aria-hidden="true" />
              Mapped outdoor places
              <small>{count(ALL_PLACE_COUNT)}</small>
            </div>
          </div>

          {ACTIVITY_GROUP_DEFINITIONS.map((group) => {
            const expanded = expandedGroup === group.id;
            const groupVisible = visibleGroups.has(group.id);
            /* The row counts every layer the category draws: climbing areas
               and via ferrata for Climbing, summits and activity places for
               Mountains & Trails. A tab count would show only the activity
               points and break the sum against the map total. */
            const groupTotal = catalogueVerifiedGroupCount(group.id);
            return (
              <div
                className={`globe-category${groupVisible ? " is-on" : ""}`}
                key={group.id}
              >
                <div className="globe-category__head">
                  <button
                    type="button"
                    className="globe-category__toggle"
                    aria-pressed={groupVisible}
                    onClick={() => toggleGroup(group.id)}
                    title={group.summary}
                  >
                    <span
                      className="globe-category__dot"
                      style={{ background: group.color }}
                      aria-hidden="true"
                    />
                    <span className="globe-category__label">{group.label}</span>
                    <small>{count(groupTotal)} places</small>
                  </button>
                  <button
                    type="button"
                    className="globe-category__expand"
                    aria-expanded={expanded}
                    aria-controls={`globe-group-${group.id}`}
                    aria-label={`${expanded ? "Hide" : "Show"} ${
                      group.label
                    } disciplines`}
                    onClick={() =>
                      setExpandedGroup(expanded ? null : group.id)
                    }
                  >
                    <span aria-hidden="true">⌄</span>
                  </button>
                </div>

                {expanded ? (
                  <div
                    className="globe-category__disciplines"
                    id={`globe-group-${group.id}`}
                  >
                    {activityDisciplineOptions(group.id).map((discipline) => {
                      const disciplineVisible =
                        groupVisible && !hiddenDisciplines.has(discipline.id);
                      const disciplineCount = disciplineTotal(
                        group.id,
                        discipline.id,
                      );
                      return (
                        <button
                          type="button"
                          key={discipline.id}
                          className={`globe-category__discipline${
                            disciplineVisible ? " is-on" : ""
                          }`}
                          aria-pressed={disciplineVisible}
                          onClick={() =>
                            toggleDiscipline(group.id, discipline.id)
                          }
                          title={discipline.summary}
                        >
                          <span
                            className="globe-category__subdot"
                            style={{
                              borderColor: group.color,
                              background: disciplineVisible
                                ? group.color
                                : "transparent",
                            }}
                            aria-hidden="true"
                          />
                          <span>{discipline.label}</span>
                          <small>
                            {disciplineCount === null
                              ? "…"
                              : count(disciplineCount)}
                          </small>
                        </button>
                      );
                    })}
                    {group.id === "climbing" ? (
                      <ClimbingMarkerLegend />
                    ) : null}
                    {group.id === "climbing" ? (
                      <p className="globe-category__note">
                        Counts use the map points; an OSM only badge marks an
                        OpenStreetMap source.
                      </p>
                    ) : null}
                    {group.id === "caving" ? (
                      <p className="globe-category__note">
                        {catalogueDisciplineCount("caving", "show-caves")}{" "}
                        show caves and{" "}
                        {catalogueDisciplineCount("caving", "guided-caving")}{" "}
                        guided cave records come from the cave layer.{" "}
                        {catalogueDisciplineCount("caving", "public-access-caves")}{" "}
                        other public-access caves stay in All; they have no
                        show-cave or guided operation recorded.
                      </p>
                    ) : null}
                    {group.id === "air" ? (
                      <p className="globe-category__note">
                        Mapped OSM paragliding and hang-gliding take-off
                        points; no operator or official-site list is published.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {activityLoading ? (
          <p className="map-data-status" role="status">
            Loading outdoor place categories…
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
      </div>

      <div
        className="explore-meta"
        aria-label={`${PEAK_RECORDS.length.toLocaleString("en-US")} peaks, ${climbingAreaCount.toLocaleString("en-US")} climbing places, ${caveCount.toLocaleString("en-US")} caves, and ${activityCount.toLocaleString("en-US")} activity places`}
      >
        <Link to="/explore?category=summits">
          <strong>{PEAK_RECORDS.length.toLocaleString("en-US")}</strong> peaks
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/explore?category=climbing">
          <strong>{climbingAreaCount.toLocaleString("en-US")}</strong> climbing
          places
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/explore?category=caves">
          <strong>{caveCount.toLocaleString("en-US")}</strong> caves
        </Link>
        <span aria-hidden="true">/</span>
        <Link to="/activities">
          <strong>{activityCount.toLocaleString("en-US")}</strong> activity places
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
          <p className="eyebrow">
            Caving · Public-access cave · {selectedCave.country}
          </p>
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
            {selectedTrail
              ? ` · ${formatDistance(selectedTrail.distanceKm, units)} trail line`
              : ""}
          </p>
          <div className="globe-preview__actions">
            <Link to={`/activities/${selectedActivity.slug}`} className="button">
              View place
            </Link>
          </div>
        </aside>
      ) : null}

      {selectedRoute ? (
        <aside
          className="globe-preview"
          aria-label={`${selectedRoute.name} preview`}
        >
          <button
            type="button"
            className="globe-preview__close"
            onClick={() => setSelected(null)}
            aria-label="Close route preview"
          >
            ×
          </button>
          <p className="eyebrow">
            Long-distance route · {selectedRoute.country}
          </p>
          <h2>{selectedRoute.name}</h2>
          <p className="globe-preview__meta">
            {formatDistance(selectedRoute.distanceKm, units)} ·{" "}
            {selectedRoute.states.length} states · one trail line, not a
            state-by-state POI count
          </p>
          <div className="globe-preview__actions">
            <Link to={`/trails/${selectedRoute.slug}`} className="button">
              View route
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
            {peakActivityLabel(peakActivityId(selectedPeak)) || "Summit record"}
            {peakListLabel(selectedPeak)
              ? ` · ${peakListLabel(selectedPeak)}`
              : ""}
            {typeof selectedPeak.rank === "number"
              ? ` · #${selectedPeak.rank}`
              : ""}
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
          </div>
        </aside>
      ) : null}
    </section>
  );
}
