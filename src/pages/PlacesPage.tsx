import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ActivityCatalogue from "../components/ActivityCatalogue";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import SummitCatalogue from "../components/SummitCatalogue";
import { LISTS, PEAKS } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { PLACES_TAB_PHOTOS, type PlacesTab } from "../data/tabPhotos";
import {
  ACTIVITY_DEFINITIONS,
  ACTIVITY_GROUPS,
  ACTIVITY_GROUP_DEFINITIONS,
  type ActivityGroupId,
} from "../types/activity";
import { WORLD_SUMMITS_META } from "../data/worldSummits";
import DoabilityBadge from "../components/DoabilityBadge";
import DoabilityBanner from "../components/DoabilityBanner";
import { loadCaveSystems, type CaveSystem } from "../lib/caves";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import { GATE_COUNTS } from "../lib/gateCounts";
import {
  CATALOGUE_COUNTS,
  catalogueGroupTabCount,
  catalogueVerifiedGroupTabCount,
} from "../lib/catalogueCounts";
import {
  buildSpotHierarchyStats,
  countSpotsByDiscipline,
  loadClimbingSpots,
  spotDisciplineSummary,
  spotHasDiscipline,
  SPOT_COORDINATE_LABELS,
  SPOT_DISCIPLINES,
  SPOT_DISCIPLINE_LABELS,
  SPOT_VERIFICATION_LABELS,
  type ClimbingSpot,
  type SpotDiscipline,
} from "../lib/climbingSpots";
import { formatAccuracy, formatDistance } from "../lib/format";
import { distanceKm } from "../lib/geo";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";

const PAGE_SIZE = 60;
const PEAK_LIST_COUNT = LISTS.filter((list) => list.subject === "peak").length;
type CatalogueTab = PlacesTab;

const TAB_PATHS: Record<CatalogueTab, string> = {
  spots: "/climbing",
  caves: "/caves",
  summits: "/summits",
  climbing: "/activities/climbing",
  "mountains-trails": "/activities/mountains-trails",
  caving: "/activities/caving",
  paddling: "/activities/paddling",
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

type DoabilityFilter = "verified" | "source" | "all";

/** Default to the verified view; all source-admitted records stay one click away. */
function doabilityFromParam(value: string | null): DoabilityFilter {
  return value === "verified" || value === "source" || value === "all"
    ? value
    : "verified";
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
    "all" | "show-caves" | "public-access-caves" | "guided-caving"
  >("all");
  const [caveVisible, setCaveVisible] = useState(PAGE_SIZE);
  const [caveDoability, setCaveDoability] = useState<DoabilityFilter>(
    "verified",
  );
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

  /* Count the countries inside the current browse scope, search and style so
     an option never advertises records the list cannot show. The selected
     country is deliberately not applied here; the other options must keep
     their counts while one is chosen. */
  const countries = useMemo(() => {
    if (!spots) return [] as [string, number][];
    const needle = deferredQuery.trim().toLowerCase();
    const counts = new Map<string, number>();
    for (const spot of spots) {
      if (!needle && scope === "top" && spot.parentKey !== null) continue;
      if (needle && !spot.searchText.includes(needle)) continue;
      if (discipline !== "all" && !spotHasDiscipline(spot, discipline)) {
        continue;
      }
      if (doability === "verified" && !spot.doabilityVerified) continue;
      if (doability === "source" && spot.doabilityVerified) continue;
      counts.set(spot.country, (counts.get(spot.country) ?? 0) + 1);
    }
    /* Keep a selected country in the list even when the current style or
       search has no record in it, so the control never shows a blank value. */
    if (country !== "all" && !counts.has(country)) counts.set(country, 0);
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [spots, deferredQuery, scope, discipline, doability, country]);

  const hierarchy = useMemo(
    () => buildSpotHierarchyStats(spots ?? []),
    [spots],
  );
  const spotsByKey = useMemo(
    () => new Map((spots ?? []).map((spot) => [spot.key, spot])),
    [spots],
  );
  const inScope = useMemo(() => {
    if (!spots) return [] as ClimbingSpot[];
    const needle = deferredQuery.trim().toLowerCase();
    return spots.filter((spot) => {
      if (country !== "all" && spot.country !== country) return false;
      if (doability === "verified" && !spot.doabilityVerified) return false;
      if (doability === "source" && spot.doabilityVerified) return false;
      /* A search always checks every record, including sub-areas. Browsing
         without a query starts at the published roots instead of flattening
         52,000 records into one alphabetical wall. */
      if (!needle && scope === "top" && spot.parentKey !== null) return false;
      return !needle || spot.searchText.includes(needle);
    });
  }, [spots, country, deferredQuery, scope, doability]);

  /* Count the styles inside the current search, country and scope, so the
     filter never advertises spots the list below cannot show. */
  const disciplineCounts = useMemo(
    () => countSpotsByDiscipline(inScope),
    [inScope],
  );

  const filtered = useMemo(
    () =>
      discipline === "all"
        ? inScope
        : inScope.filter((spot) => spotHasDiscipline(spot, discipline)),
    [inScope, discipline],
  );

  /* The evidence filter counts every source-admitted record in the loaded
     catalogue, not only the doability-verified subset. */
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
  const sourceOnlyCount = spots
    ? spots.length - spotEvidence.doabilityVerified
    : CATALOGUE_COUNTS.climbing - GATE_COUNTS.climbing.verified;
  const spotNote = spots
    ? `${count(spotEvidence.doabilityVerified)} doability-verified climbing areas. ${count(spots.length)} are source-admitted; ${count(sourceOnlyCount)} are source-only and labelled not verified. ${count(spotEvidence.identity)} carry an independent Wikipedia identity, ${count(spotEvidence.linked)} link to a Mountain Project record and ${count(spotEvidence.openBeta)} link to their exact OpenBeta area page.`
    : `${count(GATE_COUNTS.climbing.verified)} doability-verified climbing areas out of ${count(CATALOGUE_COUNTS.climbing)} source-admitted. The rest are labelled source-only.`;

  /* Caving is served by the cave catalogue, not duplicated as a second set
     of activity records. Each system has one primary caving discipline:
     verified destination (show cave) or other public-access cave. */
  const cavePool = useMemo(() => {
    if (!caves) return [] as CaveSystem[];
    const gated = caves.filter((cave) => {
      if (caveDoability === "verified" && !isDoabilityVerified("cave", cave.key)) {
        return false;
      }
      if (caveDoability === "source" && isDoabilityVerified("cave", cave.key)) {
        return false;
      }
      return true;
    });
    if (tab !== "caving" || caveDiscipline === "all") return gated;
    return gated.filter((cave) =>
      caveDiscipline === "show-caves"
        ? cave.auditClass === "verified_destination"
        : caveDiscipline === "guided-caving"
          ? cave.auditClass === "guided_caving"
          : cave.auditClass === "verified_cave",
    );
  }, [caves, tab, caveDiscipline, caveDoability]);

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

  function selectDoability(next: DoabilityFilter) {
    setDoability(next);
    const nextParams = new URLSearchParams(params);
    nextParams.delete("evidence");
    nextParams.set("doability", next);
    setParams(nextParams, { replace: true });
  }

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
        ? "Summits"
        : "Climbing areas";
  const categoryDescription = activityGroupDefinition
    ? activityGroupDefinition.summary
    : isCaves
      ? "Source-admitted public-access cave systems with mapped entrances and access evidence."
      : isSummits
        ? "Source-admitted publisher-list peaks and global-index summits, one record per summit."
        : "Doability-verified climbing areas first, with every source-admitted record labelled so the difference is visible.";
  const tabPhoto = PLACES_TAB_PHOTOS[tab];
  /* The result line is always shown once the data arrives, so a filtered or
     paged list never looks like the whole catalogue. */
  const spotNoun = deferredQuery.trim()
    ? "matches"
    : doability === "verified"
      ? "doability-verified areas"
      : doability === "source"
        ? "source-only areas"
        : scope === "all"
          ? "source-admitted records"
          : country !== "all" || discipline !== "all"
            ? "source-admitted areas"
            : "top-level source-admitted areas";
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
          Climbing areas <span>{count(GATE_COUNTS.climbing.verified)}</span>
        </Link>
        <Link
          to={TAB_PATHS.caves}
          className={`place-tab${tab === "caves" ? " place-tab--active" : ""}`}
          aria-current={tab === "caves" ? "page" : undefined}
        >
          Caves <span>{count(GATE_COUNTS.cave.verified)}</span>
        </Link>
        <Link
          to={TAB_PATHS.summits}
          className={`place-tab${tab === "summits" ? " place-tab--active" : ""}`}
          aria-current={tab === "summits" ? "page" : undefined}
        >
          Summits <span>{count(GATE_COUNTS.peak.verified)}</span>
        </Link>
        {ACTIVITY_GROUP_DEFINITIONS.map((group) => (
          <Link
            key={group.id}
            to={TAB_PATHS[group.id]}
            className={`place-tab${tab === group.id ? " place-tab--active" : ""}`}
            aria-current={tab === group.id ? "page" : undefined}
          >
            {group.label}{" "}
            <span>{count(catalogueVerifiedGroupTabCount(group.id))}</span>
          </Link>
        ))}
      </nav>

      <DoabilityBanner compact />

      <p className="place-tabs__note">
        {isSummits ? (
          <>
            {count(GATE_COUNTS.peak.verified)} doability-verified summits out of{" "}
            {count(PEAKS.length)} source-admitted: {PEAK_LIST_COUNT} publisher
            lists and a global Wikidata index of{" "}
            {count(WORLD_SUMMITS_META.count)} mountains, one record per summit.
            The rest are labelled source-only.{" "}
            <Link to="/areas">Browse by mountain range</Link>.{" "}
            <Link to="/explore?category=summits">View summits on the globe</Link>.
          </>
        ) : activityGroup === "caving" ? (
          <>
            {count(GATE_COUNTS.cave.verified)} doability-verified cave systems
            out of {count(caves?.length ?? CATALOGUE_COUNTS.cave)}{" "}
            source-admitted, built from {count(CAVES_META.publishedSystems)}{" "}
            public-access records. The rest are labelled source-only.{" "}
            <Link to="/explore?category=caving">
              View caving on the globe
            </Link>.
          </>
        ) : activityGroup ? (
          <>
            {count(catalogueVerifiedGroupTabCount(activityGroup))} doability-verified{" "}
            {activityGroupDefinition?.label.toLowerCase()}{" "}
            {catalogueVerifiedGroupTabCount(activityGroup) === 1 ? "place" : "places"}{" "}
            out of {count(catalogueGroupTabCount(activityGroup))} source-admitted.
            The rest are labelled source-only. The category has{" "}
            {
              ACTIVITY_DEFINITIONS.filter(
                (definition) => definition.group === activityGroup,
              ).length
            }{" "}
            disciplines; a discipline with no published places yet still appears
            in the filter, so the structure is visible before collection fills
            it. Every primary source resolves and mentions its activity.{" "}
            <Link to={`/explore?category=${activityGroup}`}>
              View {activityGroupDefinition?.label.toLowerCase()} on the globe
            </Link>.
          </>
        ) : isCaves ? (
          <>
            {count(GATE_COUNTS.cave.verified)} doability-verified caves out of{" "}
            {count(caves?.length ?? CATALOGUE_COUNTS.cave)} source-admitted, with
            sourced public access and grouped into entrance records.{" "}
            <Link to="/explore?category=caves">View caves on the globe</Link>.{" "}
          </>
        ) : (
          <>
            {spotNote}{" "}
            <Link to="/explore?category=climbing">
              View climbing areas on the globe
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
              <label className="form-field">
                <span>Verification</span>
                <select
                  value={caveDoability}
                  onChange={(event) => {
                    setCaveDoability(event.target.value as DoabilityFilter);
                    setCaveCountry("all");
                  }}
                >
                  <option value="verified">
                    Doability verified ({count(GATE_COUNTS.cave.verified)})
                  </option>
                  <option value="source">
                    Source-only, not verified ({" "}
                    {count(
                      (caves?.length ?? CATALOGUE_COUNTS.cave) -
                        GATE_COUNTS.cave.verified,
                    )})
                  </option>
                  <option value="all">
                    All source-admitted ({" "}
                    {count(caves?.length ?? CATALOGUE_COUNTS.cave)})
                  </option>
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
                  All <small>{count(GATE_COUNTS.cave.verified)}</small>
                </button>
                <button
                  type="button"
                  className={`type-tab${caveDiscipline === "show-caves" ? " type-tab--active" : ""}`}
                  aria-pressed={caveDiscipline === "show-caves"}
                  onClick={() => setCaveDiscipline("show-caves")}
                >
                  Established show caves{" "}
                  <small>
                    {count(GATE_COUNTS.cave.byDiscipline["show-caves"]?.verified ?? 0)}
                  </small>
                </button>
                <button
                  type="button"
                  className={`type-tab${caveDiscipline === "public-access-caves" ? " type-tab--active" : ""}`}
                  aria-pressed={caveDiscipline === "public-access-caves"}
                  onClick={() => setCaveDiscipline("public-access-caves")}
                >
                  Public-access caves{" "}
                  <small>
                    {count(
                      GATE_COUNTS.cave.byDiscipline["public-access-caves"]
                        ?.verified ?? 0,
                    )}
                  </small>
                </button>
                <button
                  type="button"
                  className={`type-tab${caveDiscipline === "guided-caving" ? " type-tab--active" : ""}`}
                  aria-pressed={caveDiscipline === "guided-caving"}
                  onClick={() => setCaveDiscipline("guided-caving")}
                >
                  Established guided caving{" "}
                  <small>
                    {count(GATE_COUNTS.cave.byDiscipline["guided-caving"]?.verified ?? 0)}
                  </small>
                </button>
              </div>
            ) : null}
            {caves ? (
              <div className="results-meta">
                <span>
                  Showing {count(Math.min(caveVisible, caveFiltered.length))} of{" "}
                  {count(caveFiltered.length)}{" "}
                  {caveDoability === "verified"
                    ? `doability-verified ${caveNoun}`
                    : caveDoability === "source"
                      ? `source-only ${caveNoun}, not verified`
                      : `source-admitted ${caveNoun}`}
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
                        <DoabilityBadge
                          verified={isDoabilityVerified("cave", cave.key)}
                          compact
                        />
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
              ? `${GATE_COUNTS.cave.verified} cave systems are doability-verified; ${GATE_COUNTS.cave.unverified} of the ${GATE_COUNTS.cave.seen} source-admitted records are source-only and labelled not verified. The verified layer covers ${GATE_COUNTS.cave.byDiscipline["show-caves"]?.verified ?? 0} show caves, ${GATE_COUNTS.cave.byDiscipline["public-access-caves"]?.verified ?? 0} other public-access caves and ${GATE_COUNTS.cave.byDiscipline["guided-caving"]?.verified ?? 0} guided caving records. Public-access evidence is not a booking or a current opening check; confirm with the operator and go with trained cavers.`
              : "Public-access evidence is not a booking or a current opening check. Confirm with the operator and go with trained cavers."}
          </p>
        </>
      ) : (
        <>
          <section className="place-controls" aria-label="Filter climbing areas">
            <div className="place-filters">
              <label className="form-field">
                <span>Search</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Yosemite, Kalymnos or Squamish"
                  aria-label="Search climbing areas by name or region"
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
              <label className="form-field">
                <span>Doability</span>
                <select
                  value={doability}
                  onChange={(event) =>
                    selectDoability(event.target.value as DoabilityFilter)
                  }
                >
                  <option value="verified">
                    Doability verified ({" "}
                    {spots ? count(spotEvidence.doabilityVerified) : "…"})
                  </option>
                  <option value="source">
                    Source-only, not verified ({" "}
                    {spots ? count(sourceOnlyCount) : "…"})
                  </option>
                  <option value="all">
                    All source-admitted ({" "}
                    {spots ? count(spots.length) : "…"})
                  </option>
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
              Loading {count(CATALOGUE_COUNTS.climbing)} climbing areas…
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
                        <DoabilityBadge
                          verified={spot.doabilityVerified}
                          compact
                        />
                        {spot.verification === "verified" ? (
                          <span className="list-index__meta">
                            Wikipedia identity check
                          </span>
                        ) : spot.hasRecordedClimbs ? (
                          <span className="list-index__meta">
                            {SPOT_VERIFICATION_LABELS.recorded}
                          </span>
                        ) : (
                          <span className="list-index__meta">
                            {spot.verification === "source"
                              ? "No recorded climbs"
                              : "Activity in sub-areas"}
                          </span>
                        )}
                        {style ? (
                          <span className="list-index__meta">{style}</span>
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
              <h2>No climbing area matches these filters.</h2>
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
                    selectDoability("verified");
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
