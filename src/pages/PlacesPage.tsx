import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import ContributionForm from "../components/ContributionForm";
import PageMetaTags from "../components/PageMetaTags";
import EmptyState from "../components/EmptyState";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import PlaceGroupNav from "../components/PlaceGroupNav";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import DoabilityBanner from "../components/DoabilityBanner";
import { PLACES_TAB_PHOTOS } from "../data/tabPhotos";
import {
  buildSpotHierarchyStats,
  countSpotsByCountry,
  countSpotsByDiscipline,
  loadClimbingSpots,
  OSM_ONLY_LABEL,
  CLIMBING_TYPE_UNKNOWN_LABEL,
  hasUnknownClimbingType,
  rankSpotsByEvidence,
  rankSpotsForSearch,
  showsOsmOnlyBadge,
  spotDisciplineSummary,
  spotHasDiscipline,
  SPOT_COORDINATE_LABELS,
  SPOT_DISCIPLINES,
  SPOT_DISCIPLINE_LABELS,
  type ClimbingSpot,
  type SpotDiscipline,
} from "../lib/climbingSpots";
import {
  spotMarkerBackground,
  spotMarkerSegments,
} from "../lib/spotMarker";
import { formatAccuracy, formatDistance } from "../lib/format";
import { distanceKm } from "../lib/geo";
import { fixedPageMeta } from "../lib/siteMeta";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";

const PAGE_SIZE = 60;

function count(value: number): string {
  return value.toLocaleString("en-US");
}

type DoabilityFilter = "all" | "verified";

/**
 * `verified` hides the rows that cite only their OpenStreetMap page. Any other
 * value, and no value, keeps every published row.
 */
function doabilityFromParam(value: string | null): DoabilityFilter {
  return value === "verified" ? "verified" : "all";
}

/**
 * The climbing catalogue: every published climbing place, filtered by country,
 * style and evidence. `/places` and `/climbing` open the same list.
 */
export default function PlacesPage() {
  const [params, setParams] = useSearchParams();
  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [scope, setScope] = useState<"top" | "all">("top");
  const [discipline, setDiscipline] = useState<SpotDiscipline | "all">("all");
  const requestedDoability =
    params.get("doability") ?? params.get("evidence");
  /* Every other group has its own list and its own address. This page keeps
     climbing, and a link to another group is sent to that list rather than
     loading the climbing catalogue for nothing. The old group words stay
     valid, so a link written before the names changed still lands right. */
  const requestedGroup = params.get("group");
  const group =
    requestedGroup === "caving"
      ? "caving"
      : requestedGroup === "cycling" || requestedGroup === "biking"
        ? "biking"
        : requestedGroup === "water" || requestedGroup === "surfing"
          ? "water"
          : "climbing";
  const requestedCountry = params.get("country");
  const [doability, setDoability] = useState<DoabilityFilter>(() =>
    doabilityFromParam(requestedDoability),
  );
  const [visible, setVisible] = useState(PAGE_SIZE);
  const deferredQuery = useDeferredValue(query);
  const { units } = useRecord();
  const { pathname } = useLocation();
  const {
    location,
    status,
    error: locationError,
    locate,
  } = useUserLocation();

  /* A country link is a starting filter, while the select stays session-local.
     Follow the URL when it changes, so Back to an unfiltered URL also clears
     the country; unrelated query-string edits do not touch it. */
  useEffect(() => {
    setCountry(requestedCountry ?? "all");
  }, [requestedCountry]);

  function awayFor(lat: number | null, lon: number | null): string | null {
    if (!location || lat === null || lon === null) return null;
    return formatDistance(
      distanceKm(location.lat, location.lon, lat, lon),
      units,
    );
  }

  function spotStyleLabel(spot: ClimbingSpot): string {
    if (discipline === "all") return spotDisciplineSummary(spot, 2);
    const styleCount =
      spot.disciplines.find((entry) => entry.id === discipline)?.count ?? 0;
    return `${SPOT_DISCIPLINE_LABELS[discipline]} · ${count(styleCount)} ${
      styleCount === 1 ? "climb" : "climbs"
    }`;
  }

  const accuracy = location ? formatAccuracy(location.accuracyM, units) : "";

  useEffect(() => {
    if (spots || error || group !== "climbing") return;
    let cancelled = false;
    loadClimbingSpots()
      .then((rows) => {
        if (!cancelled) setSpots(rows);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : "The climbing area index could not be loaded.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [spots, error, group]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, country, scope, discipline, doability]);

  /* The doability filter is linkable: a reload, a back/forward step or a
     shared URL selects the same tier. An unknown value is removed and falls
     back to the verified view. */
  useEffect(() => {
    const next = doabilityFromParam(requestedDoability);
    setDoability(next);
    if (requestedDoability === null) return;
    if (
      requestedDoability !== next ||
      params.get("doability") !== next ||
      params.has("evidence")
    ) {
      const nextParams = new URLSearchParams(params);
      nextParams.delete("evidence");
      nextParams.set("doability", next);
      setParams(nextParams, { replace: true });
    }
  }, [requestedDoability]);

  /* A country total is the size of that country in the catalogue: one per map
     point, not one per section and not only the top-level rows. Counting the
     browse level instead hid the United States under its own sections (280
     roots against 1,644 map points) and left the options 1,536 short of the
     catalogue. The options now add up to the map-point total; the selected
     country is deliberately not applied here, so the other options keep their
     counts while one is chosen. */
  const countries = useMemo(() => {
    if (!spots) return [] as [string, number][];
    const needle = deferredQuery.trim().toLowerCase();
    const matching = spots.filter((spot) => {
      if (needle && !spot.searchText.includes(needle)) return false;
      if (discipline !== "all" && !spotHasDiscipline(spot, discipline)) {
        return false;
      }
      if (doability === "verified" && !spot.doabilityVerified) return false;
      return true;
    });
    const counts = new Map(countSpotsByCountry(matching));
    /* Keep a selected country in the list even when the current style or
       search has no record in it, so the control never shows a blank value. */
    if (country !== "all" && !counts.has(country)) counts.set(country, 0);
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [spots, deferredQuery, discipline, doability, country]);

  const hierarchy = useMemo(
    () => buildSpotHierarchyStats(spots ?? []),
    [spots],
  );
  const spotsByKey = useMemo(
    () => new Map((spots ?? []).map((spot) => [spot.key, spot])),
    [spots],
  );
  /* Everything the current country, scope and search allow, before the
     evidence filter. The filter tabs count from this set, so a tab never
     advertises rows the other tab cannot show. */
  const scopeBase = useMemo(() => {
    if (!spots) return [] as ClimbingSpot[];

    const needle = deferredQuery.trim().toLowerCase();
    return spots.filter((spot) => {
      if (country !== "all" && spot.country !== country) return false;
      /* A search always checks every record, including sub-areas. Browsing
         without a query starts at the published roots instead of flattening
         52,000 records into one alphabetical wall. */
      if (!needle && scope === "top" && spot.parentKey !== null) return false;
      return !needle || spot.searchText.includes(needle);
    });
  }, [spots, country, deferredQuery, scope]);

  /* Only the verified option removes rows. OSM-only rows are listed by
     default, so the catalogue never hides a real place to look stricter. */
  const inScope = useMemo(
    () =>
      doability === "verified"
        ? scopeBase.filter((spot) => spot.doabilityVerified)
        : scopeBase,
    [scopeBase, doability],
  );

  /* Count the styles inside the current search, country and scope, so the
     filter never advertises spots the list below cannot show. */
  const disciplineCounts = useMemo(
    () => countSpotsByDiscipline(inScope),
    [inScope],
  );

  /* Browsing ranks a verified row above an OSM-only row when the two are
     otherwise equal. A search ranks by relevance first: a parent area above
     its own sectors, a plain place name above a letter-labelled sector, and
     evidence inside each tier. */
  const filtered = useMemo(() => {
    const byDiscipline =
      discipline === "all"
        ? inScope
        : inScope.filter((spot) => spotHasDiscipline(spot, discipline));
    return deferredQuery.trim()
      ? rankSpotsForSearch(byDiscipline)
      : rankSpotsByEvidence(byDiscipline);
  }, [inScope, discipline, deferredQuery]);

  /* The list also holds a crag's own sections, which have a page but no map
     point. They are entries in the list, not extra places on the globe. */
  const spotNote =
    "The list also holds a crag's own sections, which have no map point.";
  const tabPhoto = PLACES_TAB_PHOTOS.spots;
  /* The result line is always shown once the data arrives, so a filtered or
     paged list never looks like the whole catalogue. */
  const spotNoun = deferredQuery.trim() ? "matches" : "entries";
  const spotVisible = Math.min(visible, filtered.length);
  const distanceNote = (
    <span className="results-meta__distance">
      {location
        ? `Distances are straight-line${accuracy ? ` (${accuracy})` : ""}.`
        : ""}{" "}
      {!location ? (
        <button
          type="button"
          className="text-link"
          onClick={locate}
          disabled={status === "locating"}
        >
          {status === "locating" ? "Locating…" : "Use my location"}
        </button>
      ) : null}
      {locationError ? ` ${locationError}` : ""}
    </span>
  );

  if (group === "caving") {
    return <Navigate to="/caving" replace />;
  }
  if (group === "biking") {
    return <Navigate to="/cycling" replace />;
  }
  if (group === "water") {
    return <Navigate to="/water" replace />;
  }

  return (
    <div className="content-page">
      {/* `/places` and `/climbing` open the same list, so each address keeps
          its own title: a crawler never sees the same title twice. */}
      <PageMetaTags
        meta={fixedPageMeta(pathname === "/climbing" ? "/climbing" : "/places", {
          items: filtered.slice(0, 20).map((spot) => ({
            name: spot.name,
            path: `/places/${spot.slug}`,
          })),
        })}
      />
      <PageHeader
        eyebrow="Places"
        title={
          <>
            Climbing places<span className="display-italic">.</span>
          </>
        }
        description="By country and style."
        className="page-header--photo"
        aside={tabPhoto ? <SourcePhotoFigure photo={tabPhoto} /> : undefined}
      />

      <PlaceGroupNav active="climbing" />

      <DoabilityBanner compact />

      <p className="place-tabs__note">
        {spotNote}{" "}
        <Link to="/explore?category=climbing">
          Show on the globe
        </Link>.
      </p>

      <section className="place-controls" aria-label="Filter climbing places">
        <div className="place-filters">
          <label className="form-field">
            <span>Search</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Yosemite, Kalymnos or Squamish"
              aria-label="Search climbing places by name or region"
            />
          </label>
          <label className="form-field">
            <span>Country</span>
            <select
              value={country}
              onChange={(event) => setCountry(event.target.value)}
            >
              <option value="all">All countries</option>
              {countries.map(([name, total]) => (
                <option key={name} value={name}>
                  {name} ({count(total)})
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Browse</span>
            <select
              value={scope}
              onChange={(event) =>
                setScope(event.target.value === "all" ? "all" : "top")
              }
            >
              <option value="top">Top-level areas</option>
              <option value="all">All records</option>
            </select>
          </label>
        </div>

        <div
          className="place-styles"
          role="group"
          aria-label="Filter by climbing style"
        >
          <span className="eyebrow">Style</span>
          <button
            type="button"
            className={`type-tab${discipline === "all" ? " type-tab--active" : ""}`}
            aria-pressed={discipline === "all"}
            onClick={() => setDiscipline("all")}
          >
            All <small>{spots ? count(inScope.length) : "…"}</small>
          </button>
          {SPOT_DISCIPLINES.filter(
            (id) => (disciplineCounts.get(id) ?? 0) > 0 || discipline === id,
          ).map((id) => (
            <button
              key={id}
              type="button"
              className={`type-tab${discipline === id ? " type-tab--active" : ""}`}
              aria-pressed={discipline === id}
              onClick={() => setDiscipline(id)}
            >
              {SPOT_DISCIPLINE_LABELS[id]}{" "}
              <small>{count(disciplineCounts.get(id) ?? 0)}</small>
            </button>
          ))}
        </div>

        <div
          className="place-styles"
          role="group"
          aria-label="Filter by evidence"
        >
          <span className="eyebrow">Evidence</span>
          <button
            type="button"
            className={`type-tab${doability === "all" ? " type-tab--active" : ""}`}
            aria-pressed={doability === "all"}
            onClick={() => setDoability("all")}
          >
            All <small>{spots ? count(scopeBase.length) : "…"}</small>
          </button>
          <button
            type="button"
            className={`type-tab${doability === "verified" ? " type-tab--active" : ""}`}
            aria-pressed={doability === "verified"}
            onClick={() => setDoability("verified")}
          >
            Verified only{" "}
            <small>
              {spots
                ? count(
                    scopeBase.filter((spot) => spot.doabilityVerified).length,
                  )
                : "…"}
            </small>
          </button>
        </div>

        <p className="place-tabs__note">
          A place can have more than one style, so its style counts can exceed
          the total. A Map data only badge means OpenStreetMap data with no
          access check.
        </p>

        {spots ? (
          <div className="results-meta">
            <span>
              Showing {count(spotVisible)} of {count(filtered.length)} {spotNoun}
            </span>
            {distanceNote}
          </div>
        ) : null}
      </section>

      {error ? (
        <p className="place-status" role="alert">
          The list did not load. {error}
        </p>
      ) : null}

      {!spots && !error ? (
        <p className="place-status">Loading climbing places…</p>
      ) : null}

      {spots && filtered.length ? (
        <>
          <div className="list-index place-list">
            {filtered.slice(0, visible).map((spot) => {
              const located = spot.coordinateQuality === "mapped";
              const away = located ? awayFor(spot.lat, spot.lon) : null;
              const stats = hierarchy.get(spot.key);
              const parent = spot.parentKey
                ? spotsByKey.get(spot.parentKey)
                : undefined;
              const style = spotStyleLabel(spot);
              const facts = [
                stats?.descendants
                  ? `${count(stats.descendants)} sub-areas`
                  : "",
                away ? `${away} away` : "",
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <Link
                  to={`/places/${spot.slug}`}
                  className="list-index__row"
                  key={spot.key}
                >
                  <div className="list-index__main">
                    <h2>{spot.name}</h2>
                    <p>
                      {parent ? `Part of ${parent.name} · ` : ""}
                      {spot.country}
                      {spot.region ? ` · ${spot.region}` : ""}
                    </p>
                  </div>
                  <div className="list-index__progress">
                    {spot.verification === "verified" ? (
                      <span className="list-index__meta">
                        Wikipedia identity check
                      </span>
                    ) : spot.hasRecordedClimbs ? (
                      <span className="list-index__meta">Recorded climbs</span>
                    ) : (
                      <span className="list-index__meta">
                        {spot.verification === "source"
                          ? "Source page"
                          : "Activity in sub-areas"}
                      </span>
                    )}
                    {hasUnknownClimbingType(spot) ? (
                      <span className="osm-only__badge">
                        {CLIMBING_TYPE_UNKNOWN_LABEL}
                      </span>
                    ) : showsOsmOnlyBadge(spot) ? (
                      <span className="osm-only__badge">{OSM_ONLY_LABEL}</span>
                    ) : null}
                    {style ? (
                      <span className="list-index__meta list-index__style">
                        <span
                          className="list-index__marker"
                          style={{
                            background: spotMarkerBackground(
                              spotMarkerSegments(spot.disciplines),
                            ),
                          }}
                          aria-hidden="true"
                        />
                        {style}
                      </span>
                    ) : null}
                    {facts ? (
                      <span className="list-index__meta">{facts}</span>
                    ) : null}
                    {!located ? (
                      <small>{SPOT_COORDINATE_LABELS[spot.coordinateQuality]}</small>
                    ) : null}
                  </div>
                  <Icon name="arrow" size={18} />
                </Link>
              );
            })}
          </div>
          {filtered.length > visible ? (
            <div className="form-actions">
              <button
                type="button"
                className="button"
                onClick={() => setVisible((current) => current + PAGE_SIZE)}
              >
                Show {Math.min(PAGE_SIZE, filtered.length - visible)} more
              </button>
            </div>
          ) : null}
        </>
      ) : null}

      {spots && !filtered.length ? (
        <EmptyState
          icon="compass"
          eyebrow="No matches"
          title="No climbing place matches these filters."
          description="Try a shorter name, a country or another style."
        >
          <button
            type="button"
            className="button"
            onClick={() => {
              setQuery("");
              setCountry("all");
              setDiscipline("all");
              setDoability("all");
              setScope("top");
            }}
          >
            Clear filters
          </button>
        </EmptyState>
      ) : null}

      <details className="place-contribute">
        <summary>Add a missing place</summary>
        <ContributionForm mode="place" />
      </details>
    </div>
  );
}
