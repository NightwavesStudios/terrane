import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import SummitCatalogue from "../components/SummitCatalogue";
import { LISTS, PEAKS } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { MOUNTAIN_PROJECT_STATS } from "../data/mountainProject";
import { loadCaveSystems, type CaveSystem } from "../lib/caves";
import {
  buildSpotHierarchyStats,
  loadClimbingSpots,
  spotDisciplineSummary,
  spotRoleLabel,
  type ClimbingSpot,
} from "../lib/climbingSpots";
import { formatAccuracy, formatDistance } from "../lib/format";
import { distanceKm } from "../lib/geo";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";

const PAGE_SIZE = 60;
const PEAK_LIST_COUNT = LISTS.filter((list) => list.subject === "peak").length;
const MAPPED_PEAKS = PEAKS.filter(
  (peak) => typeof peak.lat === "number" && typeof peak.lon === "number",
).length;
type CatalogueTab = "spots" | "caves" | "summits";

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * The combined catalogue: worldwide climbing locations, mapped cave records
 * and the sourced summit layer on one surface. `/catalogue` and `/peaks` open
 * the summit tab; `/places` opens climbing spots and `/caves` opens entrances.
 */
export default function PlacesPage({
  initialTab = "spots",
}: {
  initialTab?: CatalogueTab;
}) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: CatalogueTab =
    requested === "summits" || requested === "spots" || requested === "caves"
      ? requested
      : initialTab;

  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [scope, setScope] = useState<"top" | "all">("top");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const deferredQuery = useDeferredValue(query);

  const [caves, setCaves] = useState<CaveSystem[] | null>(null);
  const [caveError, setCaveError] = useState("");
  const [caveQuery, setCaveQuery] = useState("");
  const [caveCountry, setCaveCountry] = useState("all");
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
              : "The climbing spot index could not be loaded.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab, spots, error]);

  useEffect(() => {
    if (tab !== "caves" || caves || caveError) return;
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
  }, [deferredQuery, country, scope, tab]);

  useEffect(() => {
    setCaveVisible(PAGE_SIZE);
  }, [deferredCaveQuery, caveCountry, tab]);

  const countries = useMemo(() => {
    if (!spots) return [] as [string, number][];
    const counts = new Map<string, number>();
    for (const spot of spots) {
      counts.set(spot.country, (counts.get(spot.country) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [spots]);

  const hierarchy = useMemo(
    () => buildSpotHierarchyStats(spots ?? []),
    [spots],
  );
  const spotsByKey = useMemo(
    () => new Map((spots ?? []).map((spot) => [spot.key, spot])),
    [spots],
  );
  const rootCount = useMemo(
    () => (spots ?? []).filter((spot) => spot.parentKey === null).length,
    [spots],
  );

  const filtered = useMemo(() => {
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

  const caveCountries = useMemo(() => {
    if (!caves) return [] as [string, number][];
    const counts = new Map<string, number>();
    for (const cave of caves) {
      counts.set(cave.country, (counts.get(cave.country) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [caves]);

  const caveFiltered = useMemo(() => {
    if (!caves) return [] as CaveSystem[];
    const needle = deferredCaveQuery.trim().toLowerCase();
    return caves.filter((cave) => {
      if (caveCountry !== "all" && cave.country !== caveCountry) return false;
      return !needle || cave.searchText.includes(needle);
    });
  }, [caves, caveCountry, deferredCaveQuery]);

  function selectTab(next: CatalogueTab) {
    const nextParams = new URLSearchParams(params);
    nextParams.set("tab", next);
    setParams(nextParams, { replace: true });
  }

  const isCaves = tab === "caves";
  const isSummits = tab === "summits";

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Catalogue"
        title={
          isCaves ? (
            <>
              Every mapped <span className="display-italic">cave.</span>
            </>
          ) : isSummits ? (
            <>
              Every sourced <span className="display-italic">summit.</span>
            </>
          ) : (
            <>
              Every climbing <span className="display-italic">place.</span>
            </>
          )
        }
        description={
          isCaves
            ? `${count(CAVES_META.publishedSystems)} audited cave records holding ${count(CAVES_META.publishedCount)} published entrances across ${CAVES_META.publishedCountries} countries from OpenStreetMap. Audit labels are automated evidence triage, not a field check.`
            : isSummits
              ? `${count(PEAKS.length)} sourced summits across ${PEAK_LIST_COUNT} complete publisher lists, with per-list membership and progress. ${count(PEAKS.length - MAPPED_PEAKS)} have no coordinates and stay off the globe.`
              : `${count(CLIMBING_SPOTS_META.count)} climbing spots across ${CLIMBING_SPOTS_META.countries} countries, with ${count(CLIMBING_SPOTS_META.mountainProjectLinked)} linked straight to Mountain Project, plus ${count(PEAKS.length)} sourced summits.`
        }
        aside={
          <div className="status-card">
            <span className="status-card__label">Coverage</span>
            {isCaves ? (
              <>
                <strong>{count(CAVES_META.publishedSystems)} caves</strong>
                <span>
                  {count(CAVES_META.publishedCount)} published entrances ·{" "}
                  {CAVES_META.publishedCountries} countries ·{" "}
                  {CAVES_META.license}
                </span>
              </>
            ) : isSummits ? (
              <>
                <strong>{count(PEAKS.length)} summits</strong>
                <span>
                  {count(MAPPED_PEAKS)} mapped on the globe ·{" "}
                  {count(PEAKS.length - MAPPED_PEAKS)} without coordinates ·{" "}
                  {PEAK_LIST_COUNT} peak lists
                </span>
              </>
            ) : (
              <>
                <strong>{count(CLIMBING_SPOTS_META.count)} spots</strong>
                <span>
                  {count(CLIMBING_SPOTS_META.mountainProjectLinked)} of{" "}
                  {count(MOUNTAIN_PROJECT_STATS.areas)} Mountain Project areas
                  direct-linked
                </span>
              </>
            )}
          </div>
        }
      />

      <section className="catalogue-kinds" aria-label="Catalogue kind">
        <div className="catalogue-kinds__row">
          <span className="eyebrow">Show</span>
          <button
            type="button"
            className={`type-tab${tab === "spots" ? " type-tab--active" : ""}`}
            aria-pressed={tab === "spots"}
            onClick={() => selectTab("spots")}
          >
            Climbing spots <small>{count(CLIMBING_SPOTS_META.count)}</small>
          </button>
          <button
            type="button"
            className={`type-tab${tab === "caves" ? " type-tab--active" : ""}`}
            aria-pressed={tab === "caves"}
            onClick={() => selectTab("caves")}
          >
            Caves <small>{count(CAVES_META.publishedSystems)}</small>
          </button>
          <button
            type="button"
            className={`type-tab${tab === "summits" ? " type-tab--active" : ""}`}
            aria-pressed={tab === "summits"}
            onClick={() => selectTab("summits")}
          >
            Summits <small>{count(PEAKS.length)}</small>
          </button>
        </div>
        <p className="catalogue-kinds__note">
          {tab === "summits"
            ? "Sourced summits from complete publisher lists, with per-list membership and progress."
            : isCaves
              ? "Cave records built from natural=cave_entrance in the OpenStreetMap snapshot. Entrances are grouped by a shared Wikipedia/Wikidata item or a shared name within 2 km; each cave page lists its entrances. No access, safety or interior claim."
              : "Location-only climbing areas from OpenBeta's worldwide index, labelled with the styles OpenBeta records where it has them. Mountain Project links are direct where the open record carries an area id; no route is imported."}{" "}
          <Link to="/about/data">Data and sources</Link>.
        </p>
      </section>

      {tab === "summits" ? (
        <SummitCatalogue />
      ) : isCaves ? (
        <>
          <section className="data-card" aria-labelledby="cave-search-title">
            <p className="eyebrow">Find a cave</p>
            <h2 id="cave-search-title">
              Search {count(CAVES_META.publishedSystems)} cave records.
            </h2>
            <div className="place-filters">
              <label className="form-field">
                <span>Name, country or another name</span>
                <input
                  type="search"
                  value={caveQuery}
                  onChange={(event) => setCaveQuery(event.target.value)}
                  placeholder="Try Škocjan, Slovenia or a country"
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
            <p className="page-footnote">
              {caves
                ? `${count(caveFiltered.length)} of ${count(caves.length)} cave records.`
                : "Loading the cave index…"}{" "}
              {location
                ? `Distances are straight-line from your current location${accuracy ? ` (${accuracy})` : ""}.`
                : null}{" "}
              {!location ? (
                <>
                  <button
                    type="button"
                    className="text-link"
                    onClick={locate}
                    disabled={status === "locating"}
                  >
                    {status === "locating" ? "Locating…" : "Use my location"}
                  </button>{" "}
                  to show how far each cave is.{" "}
                </>
              ) : null}
              {locationError ? `${locationError} ` : ""}
              Each record is a cave, not a cave survey; its mapped entrances are
              listed on the page.
            </p>
          </section>

          {caveError ? (
            <section className="data-card">
              <p className="eyebrow">Unavailable</p>
              <h2>The cave entrance index could not load.</h2>
              <p>{caveError}</p>
            </section>
          ) : null}

          {!caves && !caveError ? (
            <section className="data-card" aria-busy="true">
              <p className="eyebrow">Loading</p>
              <h2>Reading the world&apos;s caves.</h2>
              <p>
                {count(CAVES_META.publishedCount)} audited entrances are
                arriving as compressed shards. The browser keeps the result for
                this session.
              </p>
            </section>
          ) : null}

          {caves && caveFiltered.length ? (
            <>
              <div className="list-index">
                {caveFiltered.slice(0, caveVisible).map((cave) => {
                  const away = awayFor(cave.lat, cave.lon);
                  return (
                  <Link
                    to={`/caves/${cave.slug}`}
                    className="list-index__row"
                    key={cave.key}
                  >
                    <div className="list-index__main">
                      <p className="eyebrow">Cave · {cave.country}</p>
                      <h2>{cave.name}</h2>
                      <p>
                        {cave.elevationM !== null
                          ? `${cave.elevationM.toLocaleString("en-US")} m`
                          : `${cave.lat.toFixed(4)}, ${cave.lon.toFixed(4)}`}
                        {cave.primary.altNames.length
                          ? ` · also ${cave.primary.altNames[0]}`
                          : ""}
                      </p>
                      <span className="list-index__meta">
                        {cave.entrances.length === 1
                          ? "1 mapped entrance"
                          : `${cave.entrances.length} mapped entrances`}
                      </span>
                    </div>
                    <div className="list-index__progress">
                      <span className="list-index__meta">
                        {cave.primary.osmUrl
                          ? "Exact OSM element"
                          : "OSM name search"}
                      </span>
                      <small>
                        {away ? `${away} away · ` : ""}
                        {cave.lat.toFixed(3)}, {cave.lon.toFixed(3)}
                      </small>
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
              <p className="eyebrow">No match</p>
              <h2>No cave matches that search.</h2>
              <p>Try a country, a region or a shorter name.</p>
            </section>
          ) : null}

          <p className="page-footnote">
            An entrance on OpenStreetMap is not permission to enter. Caves can
            be gated, closed, protected or dangerous; check access and go with
            trained cavers.{" "}
            <Link to="/about/data">Data and sources</Link>.
          </p>
        </>
      ) : (
        <>
          <section className="data-card" aria-labelledby="spot-search-title">
            <p className="eyebrow">Browse the hierarchy</p>
            <h2 id="spot-search-title">
              Search {count(CLIMBING_SPOTS_META.count)} climbing spots.
            </h2>
            <div className="catalogue-kinds__row hierarchy-scope">
              <span className="eyebrow">Start at</span>
              <button
                type="button"
                className={`type-tab${scope === "top" ? " type-tab--active" : ""}`}
                aria-pressed={scope === "top"}
                onClick={() => setScope("top")}
              >
                Top-level areas <small>{spots ? count(rootCount) : "…"}</small>
              </button>
              <button
                type="button"
                className={`type-tab${scope === "all" ? " type-tab--active" : ""}`}
                aria-pressed={scope === "all"}
                onClick={() => setScope("all")}
              >
                All records <small>{spots ? count(spots.length) : "…"}</small>
              </button>
            </div>
            <p className="catalogue-kinds__note">
              The hierarchy starts at the {count(rootCount)} records with no
              published parent, then follows their child areas. A name search
              still checks every descendant, so a sub-area is never hidden.
            </p>
            <div className="place-filters">
              <label className="form-field">
                <span>Name or region</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Try Yosemite, Kalymnos or Squamish"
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
            </div>
            <p className="page-footnote">
              {spots
                ? deferredQuery.trim()
                  ? `${count(filtered.length)} matching spots across the full catalogue.`
                  : `${count(filtered.length)} ${
                      scope === "top"
                        ? "top-level areas"
                        : "records"
                    } shown.`
                : "Loading the spot index…"}{" "}
              {location
                ? `Distances are straight-line from your current location${accuracy ? ` (${accuracy})` : ""}.`
                : null}{" "}
              {!location ? (
                <>
                  <button
                    type="button"
                    className="text-link"
                    onClick={locate}
                    disabled={status === "locating"}
                  >
                    {status === "locating" ? "Locating…" : "Use my location"}
                  </button>{" "}
                  to show how far each spot is.{" "}
                </>
              ) : null}
              {locationError ? `${locationError} ` : ""}
              Locations only: no routes, grades or descriptions are imported;
              style labels are OpenBeta&apos;s aggregate counts.
            </p>
          </section>

          {error ? (
            <section className="data-card">
              <p className="eyebrow">Unavailable</p>
              <h2>The spot index could not load.</h2>
              <p>{error}</p>
            </section>
          ) : null}

          {!spots && !error ? (
            <section className="data-card" aria-busy="true">
              <p className="eyebrow">Loading</p>
              <h2>Reading the world&apos;s climbing spots.</h2>
              <p>
                {count(CLIMBING_SPOTS_META.count)} locations are arriving as
                compressed shards. The first load is the largest; the browser
                keeps the result for this session.
              </p>
            </section>
          ) : null}

          {spots && filtered.length ? (
            <>
              <div className="list-index">
                {filtered.slice(0, visible).map((spot) => {
                  const away = awayFor(spot.lat, spot.lon);
                  const stats = hierarchy.get(spot.key);
                  const parent = spot.parentKey
                    ? spotsByKey.get(spot.parentKey)
                    : undefined;
                  return (
                  <Link
                    to={`/places/${spot.slug}`}
                    className="list-index__row"
                    key={spot.key}
                  >
                    <div className="list-index__main">
                      <p className="eyebrow">
                        {spotRoleLabel(spot, stats)} ·{" "}
                        {spotDisciplineSummary(spot, 2) || "Style not recorded"}{" "}
                        · {spot.country}
                      </p>
                      <h2>{spot.name}</h2>
                      <p>
                        {parent ? `Part of ${parent.name} · ` : ""}
                        {spot.region ||
                          (spot.lat !== null && spot.lon !== null
                            ? `${spot.lat.toFixed(3)}, ${spot.lon.toFixed(3)}`
                            : "Location recorded without a region.")}
                      </p>
                      <span className="list-index__meta">{spot.country}</span>
                    </div>
                    <div className="list-index__progress">
                      <span className="list-index__meta">
                        {stats?.descendants
                          ? `${count(stats.descendants)} sub-areas`
                          : spot.mountainProjectId
                            ? "MP area"
                            : "OpenBeta"}
                        {away ? ` · ${away} away` : ""}
                      </span>
                      <small>
                        {spot.lat !== null && spot.lon !== null
                          ? `${spot.lat.toFixed(3)}, ${spot.lon.toFixed(3)}`
                          : "No coordinates"}
                      </small>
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
              <p className="eyebrow">No match</p>
              <h2>No climbing spot matches that search.</h2>
              <p>
                Try a country, a region or a shorter name.{" "}
                {scope === "top" && !deferredQuery.trim()
                  ? "This country may publish only sub-areas; switch to all records."
                  : ""}
              </p>
            </section>
          ) : null}

          <ContributionForm mode="place" />

          <p className="page-footnote">
            Every spot links to its source.{" "}
            <Link to="/about/data">Data and sources</Link>.
          </p>
        </>
      )}
    </div>
  );
}
