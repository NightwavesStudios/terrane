import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { PLACES } from "../data/catalogue";
import { fetchApprovedPlaces } from "../lib/api";
import { disciplineLabel } from "../lib/disciplines";
import type { Place, PlaceCoverage } from "../types/catalogue";

const COVERAGE_LABELS: Record<PlaceCoverage, string> = {
  verified: "Verified",
  community: "Community",
  stub: "Place only",
  restricted: "Restricted",
};

type CoverageFilter = "all" | PlaceCoverage;

export default function PlacesPage() {
  const [query, setQuery] = useState("");
  const [coverage, setCoverage] = useState<CoverageFilter>("all");
  const [approved, setApproved] = useState<Place[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchApprovedPlaces()
      .then((places) => {
        if (!cancelled) setApproved(places);
      })
      .catch(() => {
        // The static place layer still works when the API is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allPlaces = useMemo(() => [...PLACES, ...approved], [approved]);
  const verifiedCount = allPlaces.filter(
    (place) => place.coverage === "verified",
  ).length;
  const communityCount = allPlaces.filter(
    (place) => place.coverage === "community",
  ).length;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allPlaces.filter((place) => {
      if (coverage !== "all" && place.coverage !== coverage) return false;
      if (!needle) return true;
      return `${place.name} ${place.region ?? ""} ${place.kind}`
        .toLowerCase()
        .includes(needle);
    });
  }, [allPlaces, coverage, query]);

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Places"
        title={
          <>
            The climbing <span className="display-italic">places.</span>
          </>
        }
        description={`${allPlaces.length} published places. A place page is not a route inventory; routes appear only when a sourced list covers them.`}
        aside={
          <div className="status-card">
            <span className="status-card__label">Coverage</span>
            <strong>{verifiedCount} verified</strong>
            <span>{communityCount} community-mapped</span>
          </div>
        }
      />

      <section className="data-card" aria-labelledby="place-search-title">
        <p className="eyebrow">Find a place</p>
        <h2 id="place-search-title">Search the place layer.</h2>
        <div className="place-filters">
          <label className="form-field">
            <span>Name or region</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try Tensleep, Rumney or Valais"
            />
          </label>
          <label className="form-field">
            <span>Coverage</span>
            <select
              value={coverage}
              onChange={(event) =>
                setCoverage(event.target.value as CoverageFilter)
              }
            >
              <option value="all">All coverage</option>
              <option value="verified">Verified</option>
              <option value="community">Community</option>
              <option value="stub">Place only</option>
              <option value="restricted">Restricted</option>
            </select>
          </label>
        </div>
        <p className="page-footnote">
          {filtered.length} of {allPlaces.length} places. Community places come
          from OpenStreetMap contributors or approved contributors; they are not
          official boundaries and not a completeness claim.
        </p>
      </section>

      <ContributionForm mode="place" />

      {filtered.length ? (
        <div className="list-index">
          {filtered.map((place) => (
            <Link
              to={`/places/${place.slug}`}
              className="list-index__row"
              key={place.slug}
            >
              <div className="list-index__main">
                <p className="eyebrow">
                  {place.kind.replace("_", " ")} ·{" "}
                  {COVERAGE_LABELS[place.coverage]}
                </p>
                <h2>{place.name}</h2>
                <p>{place.summary ?? "No summary is published for this place."}</p>
                <span className="list-index__meta">
                  {place.region ?? "Region not recorded"}
                  {place.disciplines.length
                    ? ` · ${place.disciplines.map(disciplineLabel).join(" · ")}`
                    : ""}
                </span>
              </div>
              <Icon name="arrow" size={18} />
            </Link>
          ))}
        </div>
      ) : (
        <section className="data-card">
          <p className="eyebrow">No match</p>
          <h2>No place matches that search.</h2>
          <p>Try a broader name, or clear the coverage filter.</p>
        </section>
      )}

      <p className="page-footnote">
        Every place links to its source. <Link to="/about/data">Data and sources</Link>.
      </p>
    </div>
  );
}
