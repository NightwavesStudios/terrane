import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import SummitCatalogue from "../components/SummitCatalogue";
import { PEAKS } from "../data/catalogue";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { MOUNTAIN_PROJECT_STATS } from "../data/mountainProject";
import { loadClimbingSpots, type ClimbingSpot } from "../lib/climbingSpots";

const KIND_LABELS = {
  area: "Area",
  crag: "Crag",
  boulder_area: "Bouldering area",
} as const;

const PAGE_SIZE = 60;
type CatalogueTab = "spots" | "summits";

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * The combined catalogue: worldwide climbing locations and the sourced summit
 * layer on one surface. `/catalogue` and `/peaks` open the summit tab; `/places`
 * opens the climbing spots.
 */
export default function PlacesPage({
  initialTab = "spots",
}: {
  initialTab?: CatalogueTab;
}) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: CatalogueTab =
    requested === "summits" || requested === "spots" ? requested : initialTab;

  const [spots, setSpots] = useState<ClimbingSpot[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const deferredQuery = useDeferredValue(query);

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
    setVisible(PAGE_SIZE);
  }, [deferredQuery, country, tab]);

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

  const filtered = useMemo(() => {
    if (!spots) return [] as ClimbingSpot[];
    const needle = deferredQuery.trim().toLowerCase();
    return spots.filter((spot) => {
      if (country !== "all" && spot.country !== country) return false;
      return !needle || spot.searchText.includes(needle);
    });
  }, [spots, country, deferredQuery]);

  function selectTab(next: CatalogueTab) {
    const nextParams = new URLSearchParams(params);
    nextParams.set("tab", next);
    setParams(nextParams, { replace: true });
  }

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Catalogue"
        title={
          <>
            Every climbing <span className="display-italic">place.</span>
          </>
        }
        description={`${count(CLIMBING_SPOTS_META.count)} climbing spots across ${CLIMBING_SPOTS_META.countries} countries, with ${count(CLIMBING_SPOTS_META.mountainProjectLinked)} linked straight to Mountain Project, plus ${count(PEAKS.length)} sourced summits.`}
        aside={
          <div className="status-card">
            <span className="status-card__label">Coverage</span>
            <strong>{count(CLIMBING_SPOTS_META.count)} spots</strong>
            <span>
              {count(CLIMBING_SPOTS_META.mountainProjectLinked)} of{" "}
              {count(MOUNTAIN_PROJECT_STATS.areas)} Mountain Project areas
              direct-linked
            </span>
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
            : "Location-only climbing areas from OpenBeta's worldwide index. Mountain Project links are direct where the open record carries an area id; no route is imported."}{" "}
          <Link to="/about/data">Data and sources</Link>.
        </p>
      </section>

      {tab === "summits" ? (
        <SummitCatalogue />
      ) : (
        <>
          <section className="data-card" aria-labelledby="spot-search-title">
            <p className="eyebrow">Find a spot</p>
            <h2 id="spot-search-title">
              Search {count(CLIMBING_SPOTS_META.count)} climbing spots.
            </h2>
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
                ? `${count(filtered.length)} of ${count(spots.length)} spots.`
                : "Loading the spot index…"}{" "}
              Locations only: no routes, grades or descriptions are imported.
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
                {filtered.slice(0, visible).map((spot) => (
                  <Link
                    to={`/places/${spot.slug}`}
                    className="list-index__row"
                    key={spot.key}
                  >
                    <div className="list-index__main">
                      <p className="eyebrow">
                        {KIND_LABELS[spot.kind]} · {spot.country}
                        {spot.mountainProjectId ? " · Mountain Project" : ""}
                      </p>
                      <h2>{spot.name}</h2>
                      <p>
                        {spot.region ||
                          (spot.lat !== null && spot.lon !== null
                            ? `${spot.lat.toFixed(3)}, ${spot.lon.toFixed(3)}`
                            : "Location recorded without a region.")}
                      </p>
                      <span className="list-index__meta">{spot.country}</span>
                    </div>
                    <div className="list-index__progress">
                      <span className="list-index__meta">
                        {spot.mountainProjectId ? "MP area" : "OpenBeta"}
                      </span>
                      <small>
                        {spot.lat !== null && spot.lon !== null
                          ? `${spot.lat.toFixed(3)}, ${spot.lon.toFixed(3)}`
                          : "No coordinates"}
                      </small>
                    </div>
                    <Icon name="arrow" size={18} />
                  </Link>
                ))}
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
              <p>Try a country, a region or a shorter name.</p>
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
