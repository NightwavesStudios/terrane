import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ActivityCatalogue from "../components/ActivityCatalogue";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import SummitCatalogue from "../components/SummitCatalogue";
import { PEAK_ACTIVITY_COUNTS } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { PLACES_TAB_PHOTOS, type PlacesTab } from "../data/tabPhotos";
import { activityDisciplineOptions } from "../data/activityPlaces";
import {
  ACTIVITY_GROUPS,
  ACTIVITY_GROUP_DEFINITIONS,
  type ActivityGroupId,
} from "../types/activity";
import DoabilityBanner from "../components/DoabilityBanner";
import verification from "../../public/data/verification.json";
import { loadCaveSystems, type CaveSystem } from "../lib/caves";
import {
  CATALOGUE_COUNTS,
  CATALOGUE_GROUPS,
  catalogueGroupTabCount,
} from "../lib/catalogueCounts";
import {
  buildSpotHierarchyStats,
  countSpotsByCountry,
  countSpotsByDiscipline,
  loadClimbingSpots,
  mapPointSpots,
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
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";

const PAGE_SIZE = 60;
type CatalogueTab = PlacesTab;

const TAB_PATHS: Record<CatalogueTab, string> = {
  spots: "/climbing",
  caves: "/caves",
  summits: "/summits",
  climbing: "/activities/climbing",
  "mountains-trails": "/activities/mountains-trails",
  caving: "/activities/caving",
  water: "/activities/water",
  "cycling-riding": "/activities/cycling-riding",
  "snow-ice": "/activities/snow-ice",
  air: "/activities/air",
};

function isActivityGroupId(value: string | null): value is ActivityGroupId {
  return ACTIVITY_GROUPS.some((group) => group === value);
}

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
 * The combined catalogue: worldwide climbing locations, mapped cave records,
 * the sourced summit layer and the curated activity layer on one surface.
 * `/catalogue` and `/peaks` open the summit tab; `/places` opens climbing areas,
 * `/caves` opens entrances and `/activities` opens the activity layer.
 */
export default function PlacesPage({
  initialTab = "spots",
}: {
  initialTab?: CatalogueTab;
}) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: CatalogueTab =
    requested === "summits" ||
    requested === "spots" ||
    requested === "caves" ||
    isActivityGroupId(requested)
      ? requested
      : initialTab;

  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [scope, setScope] = useState<"top" | "all">("top");
  const [discipline, setDiscipline] = useState<SpotDiscipline | "all">("all");
  const requestedDoability =
    params.get("doability") ?? params.get("evidence");
  const requestedCountry = params.get("country");
  const [doability, setDoability] = useState<DoabilityFilter>(() =>
    doabilityFromParam(requestedDoability),
  );
  const [visible, setVisible] = useState(PAGE_SIZE);
  const deferredQuery = useDeferredValue(query);

  /* A country link is a starting filter, while the select stays session-local.
     Follow the URL when it changes, so Back to an unfiltered URL also clears
     the country; unrelated query-string edits do not touch it. */
  useEffect(() => {
    if (tab !== "spots") return;
    setCountry(requestedCountry ?? "all");
  }, [requestedCountry, tab]);

  const [caves, setCaves] = useState<CaveSystem[] | null>(null);
  const [caveError, setCaveError] = useState("");
  const [caveQuery, setCaveQuery] = useState("");
  const [caveCountry, setCaveCountry] = useState("all");
  const [caveDiscipline, setCaveDiscipline] = useState<
    "all" | "show-caves" | "guided-caving"
  >("all");
  const [caveVisible, setCaveVisible] = useState(PAGE_SIZE);
  const deferredCaveQuery = useDeferredValue(caveQuery);
  const { units } = useRecord();
  const {
    location,
    status,
    error: locationError,
    locate,
  } = useUserLocation();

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
    if (tab !== "spots" || spots || error) return;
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
  }, [tab, spots, error]);

  useEffect(() => {
    if ((tab !== "caves" && tab !== "caving") || caves || caveError) return;
    let cancelled = false;
    loadCaveSystems()
      .then((rows) => {
        if (!cancelled) setCaves(rows);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setCaveError(
            caught instanceof Error
              ? caught.message
              : "The cave entrance index could not be loaded.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab, caves, caveError]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [deferredQuery, country, scope, discipline, doability, tab]);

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

  useEffect(() => {
    setCaveVisible(PAGE_SIZE);
  }, [deferredCaveQuery, caveCountry, caveDiscipline, tab]);

  useEffect(() => {
    setCaveDiscipline("all");
  }, [tab]);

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

  /* Evidence counts describe every record in the loaded catalogue. */
  const spotEvidence = useMemo(() => {
    let identity = 0;
    let recorded = 0;
    let sourceOnlyIdentity = 0;
    let linked = 0;
    let openBeta = 0;
    let doabilityVerified = 0;
    for (const spot of spots ?? []) {
      if (spot.doabilityVerified) doabilityVerified += 1;
      if (spot.verification === "verified") identity += 1;
      if (spot.verification === "source") sourceOnlyIdentity += 1;
      if (spot.hasRecordedClimbs) recorded += 1;
      if (spot.mountainProjectId !== null) linked += 1;
      if (spot.openBetaUrl !== null) openBeta += 1;
    }
    return {
      identity,
      recorded,
      sourceOnlyIdentity,
      linked,
      openBeta,
      doabilityVerified,
    };
  }, [spots]);
  /* The map count is the row set the globe draws; the catalogue also lists
     a crag's sections, which have a page but no point of their own. */
  const mapPointCount = useMemo(
    () => mapPointSpots(spots ?? []).length,
    [spots],
  );
  const spotNote = spots
    ? `${count(spots.length)} published climbing places, ${count(mapPointCount)} of them map points. ${count(spotEvidence.identity)} carry an independent Wikipedia identity, ${count(spotEvidence.linked)} link to a Mountain Project record and ${count(spotEvidence.openBeta)} link to their exact OpenBeta area page.`
    : `${count(CATALOGUE_COUNTS.climbing)} drawn climbing places: crag points, ferrata routes and alpine objectives.`;

  /* Caving is served by the cave catalogue, not duplicated as a second set
     of activity records. Each system has one primary caving discipline:
     verified destination (show cave) or other public-access cave. */
  const cavePool = useMemo(() => {
    if (!caves) return [] as CaveSystem[];
    if (tab !== "caving" || caveDiscipline === "all") return caves;
    return caves.filter((cave) =>
      caveDiscipline === "show-caves"
        ? cave.auditClass === "verified_destination"
        : cave.auditClass === "guided_caving",
    );
  }, [caves, tab, caveDiscipline]);
  /* Public-access caves with no show-cave or guided operation have no row in
     this taxonomy yet. They stay in All and are reported, never relabelled. */
  const publicAccessCaveCount =
    caves?.filter((cave) => cave.auditClass === "verified_cave").length ??
    verification.counts.cave.byDiscipline["public-access-caves"].verified;

  /* As with climbing, a country option must not advertise caves the current
     search or discipline filter cannot show. The chosen country stays listed. */
  const caveCountries = useMemo(() => {
    if (!caves) return [] as [string, number][];
    const needle = deferredCaveQuery.trim().toLowerCase();
    const counts = new Map<string, number>();
    for (const cave of cavePool) {
      if (needle && !cave.searchText.includes(needle)) continue;
      counts.set(cave.country, (counts.get(cave.country) ?? 0) + 1);
    }
    if (caveCountry !== "all" && !counts.has(caveCountry)) {
      counts.set(caveCountry, 0);
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [caves, cavePool, deferredCaveQuery, caveCountry]);

  const caveFiltered = useMemo(() => {
    const needle = deferredCaveQuery.trim().toLowerCase();
    return cavePool.filter((cave) => {
      if (caveCountry !== "all" && cave.country !== caveCountry) return false;
      return !needle || cave.searchText.includes(needle);
    });
  }, [cavePool, caveCountry, deferredCaveQuery]);

  const isCaves = tab === "caves";
  const isCaving = tab === "caving";
  const isCaveBrowse = isCaves || isCaving;
  const isSummits = tab === "summits";
  const isActivityGroup = isActivityGroupId(tab);
  const activityGroup: ActivityGroupId | null = isActivityGroup ? tab : null;
  const activityGroupDefinition = ACTIVITY_GROUP_DEFINITIONS.find(
    (group) => group.id === activityGroup,
  );
  const categoryTitle = activityGroupDefinition
    ? activityGroupDefinition.label
    : isCaves
      ? "Caves"
      : isSummits
        ? "Peaks"
        : "Climbing places";
  const categoryDescription = activityGroupDefinition
    ? activityGroupDefinition.summary
    : isCaves
      ? "Published public-access cave systems with mapped entrances and access evidence."
      : isSummits
        ? "Published summit pages: a verified peak activity, a source-only peak activity, or an identity record with a source and a coordinate. Unverified rows keep their page, carry a badge and rank below the verified ones."
        : "Source-backed climbing places with hierarchy and disciplines, beside the ferrata routes and alpine objectives that have their own points and pages.";
  const tabPhoto = PLACES_TAB_PHOTOS[tab];
  /* The result line is always shown once the data arrives, so a filtered or
     paged list never looks like the whole catalogue. */
  const spotNoun = deferredQuery.trim()
    ? "matches"
    : scope === "all"
      ? "climbing places"
      : country !== "all" || discipline !== "all" || doability !== "all"
        ? "climbing places"
        : "top-level climbing places";
  const spotVisible = Math.min(visible, filtered.length);
  const caveNoun = isCaving
    ? caveFiltered.length === 1
      ? "caving place"
      : "caving places"
    : caveFiltered.length === 1
      ? "cave record"
      : "cave records";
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

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Places"
        title={
          <>
            {categoryTitle}<span className="display-italic">.</span>
          </>
        }
        description={categoryDescription}
        className="page-header--photo"
        aside={
          tabPhoto ? <SourcePhotoFigure key={tab} photo={tabPhoto} /> : undefined
        }
      />

      <nav className="place-tabs" aria-label="Kinds of place">
        <Link
          to={TAB_PATHS.spots}
          className={`place-tab${tab === "spots" ? " place-tab--active" : ""}`}
          aria-current={tab === "spots" ? "page" : undefined}
        >
          Climbing places <span>{count(CATALOGUE_COUNTS.climbing)}</span>
        </Link>
        <Link
          to={TAB_PATHS.caves}
          className={`place-tab${tab === "caves" ? " place-tab--active" : ""}`}
          aria-current={tab === "caves" ? "page" : undefined}
        >
          Caves <span>{count(CATALOGUE_COUNTS.cave)}</span>
        </Link>
        <Link
          to={TAB_PATHS.summits}
          className={`place-tab${tab === "summits" ? " place-tab--active" : ""}`}
          aria-current={tab === "summits" ? "page" : undefined}
        >
          Peaks <span>{count(CATALOGUE_COUNTS.peak)}</span>
        </Link>
        {CATALOGUE_GROUPS.map((group) => (
          <Link
            key={group.id}
            to={TAB_PATHS[group.id]}
            className={`place-tab${tab === group.id ? " place-tab--active" : ""}`}
            aria-current={tab === group.id ? "page" : undefined}
          >
            {group.label}{" "}
            <span>{count(catalogueGroupTabCount(group.id))}</span>
          </Link>
        ))}
      </nav>

      <DoabilityBanner compact />

      <p className="place-tabs__note">
        {isSummits ? (
          <>
            {count(CATALOGUE_COUNTS.peak)} peaks:{" "}
            {count(CATALOGUE_COUNTS.peakVerified)} verified peak activities,{" "}
            {count(CATALOGUE_COUNTS.peakSourceOnly)} peak activities kept with
            their source record but without an access verdict, and{" "}
            {count(CATALOGUE_COUNTS.peakIdentity)} identity-only summit
            records. A source-only row carries its badge and ranks below a
            verified row; nothing is dropped for being weak.{" "}
            {count(PEAK_ACTIVITY_COUNTS.byActivity["peak-bagging"])}{" "}
            peak activities are roster objectives and{" "}
            {count(PEAK_ACTIVITY_COUNTS.byActivity.hike + PEAK_ACTIVITY_COUNTS.byActivity.scramble + PEAK_ACTIVITY_COUNTS.byActivity.mountaineering)}{" "}
            are route-stated.{" "}
            <Link to="/areas">Browse by mountain range</Link>.{" "}
            <Link to="/explore?category=summits">View peaks on the globe</Link>.
          </>
        ) : activityGroup === "caving" ? (
          <>
            {count(caves?.length ?? CATALOGUE_COUNTS.cave)} cave systems with a
            positive doability verdict, drawn from{" "}
            {count(CAVES_META.publishedSystems)} public-access source records.{" "}
            <Link to="/explore?category=caving">
              View caving on the globe
            </Link>.
          </>
        ) : activityGroup ? (
          <>
            {count(catalogueGroupTabCount(activityGroup))}{" "}
            {activityGroupDefinition?.label.toLowerCase()}{" "}
            {catalogueGroupTabCount(activityGroup) === 1 ? "place" : "places"}.
            The category has{" "}
            {activityDisciplineOptions(activityGroup).length}{" "}
            disciplines; a discipline with no published places yet still appears
            in the filter, so the structure is visible before collection fills
            it. Every primary source resolves and mentions its activity.{" "}
            <Link to={`/explore?category=${activityGroup}`}>
              View {activityGroupDefinition?.label.toLowerCase()} on the globe
            </Link>.
          </>
        ) : isCaves ? (
          <>
            {count(caves?.length ?? CATALOGUE_COUNTS.cave)} caves, with sourced
            public access and grouped into entrance records.{" "}
            <Link to="/explore?category=caves">View caves on the globe</Link>.{" "}
          </>
        ) : (
          <>
            {spotNote}{" "}
            <Link to="/explore?category=climbing">
              View climbing places on the globe
            </Link>.{" "}
          </>
        )}{" "}
        <Link to="/about/data">Data and sources</Link>.
      </p>

      {isSummits ? (
        <SummitCatalogue />
      ) : activityGroup && !isCaving ? (
        <ActivityCatalogue key={activityGroup} group={activityGroup} />
      ) : isCaveBrowse ? (
        <>
          <section
            className="place-controls"
            aria-label={isCaving ? "Filter caving places" : "Filter caves"}
          >
            <div className="place-filters">
              <label className="form-field">
                <span>Search</span>
                <input
                  type="search"
                  value={caveQuery}
                  onChange={(event) => setCaveQuery(event.target.value)}
                  placeholder="Name or country"
                  aria-label="Search caves by name or country"
                />
              </label>
              <label className="form-field">
                <span>Country</span>
                <select
                  value={caveCountry}
                  onChange={(event) => setCaveCountry(event.target.value)}
                >
                  <option value="all">All countries</option>
                  {caveCountries.map(([name, total]) => (
                    <option key={name} value={name}>
                      {name} ({count(total)})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {isCaving ? (
              <div
                className="place-styles"
                role="group"
                aria-label="Filter caving places by discipline"
              >
                <span className="eyebrow">Discipline</span>
                <button
                  type="button"
                  className={`type-tab${caveDiscipline === "all" ? " type-tab--active" : ""}`}
                  aria-pressed={caveDiscipline === "all"}
                  onClick={() => setCaveDiscipline("all")}
                >
                  All <small>{count(caves?.length ?? CATALOGUE_COUNTS.cave)}</small>
                </button>
                <button
                  type="button"
                  className={`type-tab${caveDiscipline === "show-caves" ? " type-tab--active" : ""}`}
                  aria-pressed={caveDiscipline === "show-caves"}
                  onClick={() => setCaveDiscipline("show-caves")}
                >
                  Show Caves{" "}
                  <small>
                    {count(
                      caves?.filter(
                        (cave) => cave.auditClass === "verified_destination",
                      ).length ??
                        verification.counts.cave.byDiscipline["show-caves"]
                          .verified,
                    )}
                  </small>
                </button>
                <button
                  type="button"
                  className={`type-tab${caveDiscipline === "guided-caving" ? " type-tab--active" : ""}`}
                  aria-pressed={caveDiscipline === "guided-caving"}
                  onClick={() => setCaveDiscipline("guided-caving")}
                >
                  Guided Caves{" "}
                  <small>
                    {count(
                      caves?.filter((cave) => cave.auditClass === "guided_caving")
                        .length ??
                        verification.counts.cave.byDiscipline["guided-caving"]
                          .verified,
                    )}
                  </small>
                </button>
              </div>
            ) : null}
            {isCaving && publicAccessCaveCount ? (
              <p className="place-tabs__note">
                {count(publicAccessCaveCount)} other public-access caves stay
                under All. They have public-access evidence, but no show-cave or
                guided operation is recorded.
              </p>
            ) : null}
            {caves ? (
              <div className="results-meta">
                <span>
                  Showing {count(Math.min(caveVisible, caveFiltered.length))} of{" "}
                  {count(caveFiltered.length)}{" "}
                  {caveNoun}
                </span>
                {distanceNote}
              </div>
            ) : null}
          </section>

          {caveError ? (
            <p className="place-status" role="alert">
              The cave index could not load. {caveError}
            </p>
          ) : null}

          {!caves && !caveError ? (
            <p className="place-status">
              {isCaving ? "Loading the caving index…" : "Loading the cave index…"}
            </p>
          ) : null}

          {caves && caveFiltered.length ? (
            <>
              <div className="list-index place-list">
                {caveFiltered.slice(0, caveVisible).map((cave) => {
                  const away = awayFor(cave.lat, cave.lon);
                  const meta = [
                    cave.elevationM !== null
                      ? `${cave.elevationM.toLocaleString("en-US")} m`
                      : "",
                    away ? `${away} away` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <Link
                      to={`/caves/${cave.slug}`}
                      className="list-index__row"
                      key={cave.key}
                    >
                      <div className="list-index__main">
                        <h2>{cave.name}</h2>
                        <p>
                          {cave.country}
                          {cave.primary.altNames.length
                            ? ` · also ${cave.primary.altNames[0]}`
                            : ""}
                        </p>
                      </div>
                      <div className="list-index__progress">
                        <span className="list-index__meta">
                          {cave.entrances.length === 1
                            ? "1 mapped entrance"
                            : `${cave.entrances.length} mapped entrances`}
                        </span>
                        {meta ? (
                          <small className="list-index__meta">{meta}</small>
                        ) : null}
                      </div>
                      <Icon name="arrow" size={18} />
                    </Link>
                  );
                })}
              </div>
              {caveFiltered.length > caveVisible ? (
                <div className="form-actions">
                  <button
                    type="button"
                    className="button"
                    onClick={() =>
                      setCaveVisible((current) => current + PAGE_SIZE)
                    }
                  >
                    Show{" "}
                    {Math.min(PAGE_SIZE, caveFiltered.length - caveVisible)}{" "}
                    more
                  </button>
                </div>
              ) : null}
            </>
          ) : null}

          {caves && !caveFiltered.length ? (
            <section className="data-card">
              <h2>
                {isCaving && caveDiscipline === "guided-caving"
                  ? "No guided caving record matches that search."
                  : "No cave matches that search."}
              </h2>
              <p>
                {isCaving && caveDiscipline === "guided-caving"
                  ? "Guided caving records are cave systems whose source text names an established guided tour, ranger-guided visit or guided caving trip."
                  : "Try a country, a region or a shorter name."}
              </p>
            </section>
          ) : null}

          <p className="page-footnote">
            {isCaving
              ? `${caves?.length ?? CATALOGUE_COUNTS.cave} cave systems from public-access records. Public-access evidence is not a booking or a current opening check; confirm with the operator and go with trained cavers.`
              : "Public-access evidence is not a booking or a current opening check. Confirm with the operator and go with trained cavers."}
          </p>
        </>
      ) : (
        <>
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
                        scopeBase.filter((spot) => spot.doabilityVerified)
                          .length,
                      )
                    : "…"}
                </small>
              </button>
            </div>

            <p className="place-tabs__note">
              An area can carry more than one style, so the style counts can add
              up to more than the browse total; All counts each area once. A
              place marked “OSM only” is listed from its OpenStreetMap element
              page and is not checked for access; Verified only hides those
              places, and the default view keeps them.
            </p>

            {spots ? (
              <div className="results-meta">
                <span>
                  Showing {count(spotVisible)} of {count(filtered.length)}{" "}
                  {spotNoun}
                </span>
                {distanceNote}
              </div>
            ) : null}
          </section>

          {error ? (
            <p className="place-status" role="alert">
              The climbing area index could not load. {error}
            </p>
          ) : null}

          {!spots && !error ? (
            <p className="place-status">
              Loading climbing places…
            </p>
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
                        {showsOsmOnlyBadge(spot) ? (
                          <span className="osm-only__badge">OSM only</span>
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
                          <small>
                            {SPOT_COORDINATE_LABELS[spot.coordinateQuality]}
                          </small>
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
            <section className="data-card">
              <h2>No climbing place matches these filters.</h2>
              <p>
                Try a country, a shorter name or a different style
                {scope === "top" && !deferredQuery.trim()
                  ? ", or browse all records to include sub-areas"
                  : ""}
                .
              </p>
              <div className="form-actions">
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
              </div>
            </section>
          ) : null}

          <details className="place-contribute">
            <summary>Add a missing place</summary>
            <ContributionForm mode="place" />
          </details>
        </>
      )}
    </div>
  );
}
