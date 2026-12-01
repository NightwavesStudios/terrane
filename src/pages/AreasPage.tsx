import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { PEAK_AREAS, isPublisherSection } from "../lib/peakAreas";

/** Every range name the summit sources record, with its grouped peaks. */
export default function AreasPage() {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const areas = useMemo(
    () =>
      term
        ? PEAK_AREAS.filter((area) => area.name.toLowerCase().includes(term))
        : PEAK_AREAS,
    [term],
  );
  const peakCount = PEAK_AREAS.reduce((total, area) => total + area.count, 0);

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Catalogue / Areas"
        title={
          <>
            Every catalogue <span className="display-italic">area.</span>
          </>
        }
        description={`${PEAK_AREAS.length} range names recorded by the summit sources, grouping ${peakCount.toLocaleString("en-US")} peaks. The grouping is derived; no name is a surveyed boundary.`}
        aside={
          <div className="status-card">
            <span className="status-card__label">Grouping</span>
            <strong>{PEAK_AREAS.length} areas</strong>
            <span>Source range names only · no invented boundary</span>
          </div>
        }
      />

      <section className="data-card" aria-label="Area index">
        <label className="form-field">
          <span>Search the range names</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try Cairngorms, Sawatch or Lake District"
          />
        </label>
        <p className="page-footnote">
          Some names are publisher section headings, kept as published. A peak
          whose source records no range has no area page.
        </p>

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
          <p className="detail-copy">
            No catalogue area matches “{query.trim()}”.
          </p>
        )}
      </section>

      <p className="page-footnote">
        <Link to="/places?tab=summits" className="text-link">
          Browse the summits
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
