import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon";
import {
  SURF_BREAKS,
  breakTypeLabel,
  surfRegionCounts,
  type SurfBreak,
} from "../lib/surfing";

/**
 * The Water group. It holds one group for now: Surfing, over one record per
 * surf break. A break is a point, not a stretch of coast, so the list is a
 * plain index of named breaks.
 */
function BreakRow({ entry }: { entry: SurfBreak }) {
  return (
    <Link to={`/water/surfing/${entry.slug}`} className="list-index__row">
      <div className="list-index__main">
        <h2>{entry.name}</h2>
        <p>
          {entry.country} · {entry.region}
        </p>
      </div>
      <div className="list-index__progress">
        {entry.breakType ? (
          <span className="list-index__meta">{breakTypeLabel(entry)}</span>
        ) : null}
      </div>
      <Icon name="arrow" size={18} />
    </Link>
  );
}

export default function SurfingBrowse() {
  const [region, setRegion] = useState("all");
  const regions = useMemo(() => surfRegionCounts(SURF_BREAKS), []);
  const listed = useMemo(
    () =>
      region === "all"
        ? SURF_BREAKS
        : SURF_BREAKS.filter((entry) => entry.region === region),
    [region],
  );

  return (
    <>
      <div className="poi-section-head">
        <h2 id="surfing-title">Surfing</h2>
        <span className="poi-badge poi-badge--quiet">
          {SURF_BREAKS.length} {SURF_BREAKS.length === 1 ? "break" : "breaks"}
        </span>
      </div>

      <section className="place-controls" aria-label="Filter surf breaks">
        <div className="place-filters">
          <label className="form-field">
            <span>Region</span>
            <select
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              aria-label="Filter surf breaks by region"
            >
              <option value="all">All regions</option>
              {regions.map(([name, total]) => (
                <option key={name} value={name}>
                  {name} ({total})
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="results-meta">
          <span>
            {listed.length} {listed.length === 1 ? "break" : "breaks"}
          </span>
        </div>
      </section>

      {listed.length ? (
        <div className="list-index place-list">
          {listed.map((entry) => (
            <BreakRow key={entry.id} entry={entry} />
          ))}
        </div>
      ) : (
        <p className="place-status">No surf break is published for this region yet.</p>
      )}
    </>
  );
}
