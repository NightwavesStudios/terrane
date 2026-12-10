import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { PEAKS } from "../data/catalogue";
import { PEAK_AREAS, isPublisherSection } from "../lib/peakAreas";

/** Every range name the summit sources record, with its grouped peaks. */
export default function AreasPage() {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const areas = useMemo(
    () =>
      term
        ? PEAK_AREAS.filter((area) =>
            area.name.toLowerCase().includes(term),
          )
        : PEAK_AREAS,
    [term],
  );
  const peakCount = PEAK_AREAS.reduce(
    (total, area) => total + area.count,
    0,
  );

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Places / Mountain ranges"
        title={
          <>
            Mountain <span className="display-italic">ranges.</span>
          </>
        }
        description={`${PEAK_AREAS.length} range names, grouping ${peakCount.toLocaleString("en-US")} of the ${PEAKS.length.toLocaleString("en-US")} peak activities. Labels from the sources, not surveyed boundaries.`}
      />

      <section className="data-card" aria-label="Range index">
        <label className="form-field">
          <span>Search the range names</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try Sawatch or Cairngorms"
          />
        </label>
        {areas.length ? (
          <div className="area-index">
            {areas.map((area) => (
              <Link
                key={area.slug}
                to={`/areas/${area.slug}`}
                className="area-row"
              >
                <span>
                  <strong>{area.name}</strong>
                  <small>
                    {isPublisherSection(area.name)
                      ? "Publisher section"
                      : "Recorded range"}
                  </small>
                </span>
                <span className="area-row__count">
                  {area.count.toLocaleString("en-US")} peaks
                </span>
                <Icon name="arrow" size={16} />
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="peak"
            eyebrow="No matches"
            title={`No mountain range matches “${query.trim()}”.`}
            description="Try a shorter name."
          >
            <button type="button" className="button" onClick={() => setQuery("")}>
              Clear search
            </button>
          </EmptyState>
        )}
      </section>

      <p className="page-footnote">
        Every range with at least two mapped peaks is shown. Some names are
        publisher section headings, kept as published.{" "}
        <Link to="/summits" className="text-link">
          Browse the peak activities
        </Link>{" "}
        ·{" "}
        <Link to="/about/data" className="text-link">
          Data and sources
        </Link>
        .
      </p>
    </div>
  );
}
