import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { PEAKS, PEAK_ACTIVITY_COUNTS, PLACES } from "../data/catalogue";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import DoabilityBanner from "../components/DoabilityBanner";
import { DISCIPLINE_FAMILIES, disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel, type Freshness } from "../lib/freshness";
import { PEAK_AREAS } from "../lib/peakAreas";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";

export default function DataPage() {
  const placeSources = PLACES.flatMap((place) => place.sources);
  const freshness = placeSources.reduce<Record<Freshness, number>>(
    (counts, source) => {
      counts[freshnessFor(source.verifiedAt)] += 1;
      return counts;
    },
    { current: 0, aging: 0, stale: 0, unknown: 0 },
  );
  const coverage = PEAKS.reduce(
    (tally, peak) => {
      if (typeof peak.lat === "number" && typeof peak.lon === "number") {
        tally.coordinates += 1;
      }
      if (peak.prominenceM !== undefined) tally.prominence += 1;
      if (peak.range?.trim()) tally.range += 1;
      if (peak.sourceUrl) tally.source += 1;
      if (peak.ascent) tally.ascent += 1;
      return tally;
    },
    { coordinates: 0, prominence: 0, range: 0, source: 0, ascent: 0 },
  );
  const areaPeaks = PEAK_AREAS.reduce((total, area) => total + area.count, 0);
  const peakShare = (count: number) =>
    `${Math.round((count / PEAKS.length) * 100)}%`;
  const coverageRows: [string, number][] = [
    ["With coordinates", coverage.coordinates],
    ["With prominence", coverage.prominence],
    ["With a recorded range", coverage.range],
    ["With a source link", coverage.source],
    ["With a source-stated ascent route", coverage.ascent],
    [
      "With a publisher-roster peak-bagging objective",
      PEAK_ACTIVITY_COUNTS.byActivity["peak-bagging"],
    ],
  ];
  return (
    <div className="content-page">
      <PageHeader
        eyebrow="About / Data"
        title={
          <>
            Data &amp; <span className="display-italic">sources.</span>
          </>
        }
        description="Where every place, height and coordinate came from."
      />

      <div className="data-layout">
        <section className="data-card" id="catalogue-overview" aria-labelledby="catalogue-overview">
          <p className="eyebrow">Catalogue</p>
          <h2 id="catalogue-overview">Two kinds of place.</h2>
          <DoabilityBanner />
          <p className="page-footnote">
            The counts describe the published catalogue. Every record is checked
            against an exact source page before it is published.
          </p>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">Kind</th>
                <th scope="col">Records</th>
                <th scope="col">Source</th>
                <th scope="col">What it is</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  <Link to="/climbing">Climbing places</Link>
                </th>
                <td data-label="Records">
                  {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")}
                </td>
                <td data-label="Source">OpenBeta · OSM · Wikidata</td>
                <td data-label="What it is">
                  Crag points, via ferrata routes and alpine objectives
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <Link to="/summits">Peaks</Link>
                </th>
                <td data-label="Records">
                  {PEAKS.length.toLocaleString("en-US")}
                </td>
                <td data-label="Source">
                  Publisher rosters · Wikidata · source-stated routes
                </td>
                <td data-label="What it is">
                  Summits with a source-stated route or a roster objective
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="data-card" id="doability">
          <p className="eyebrow">Evidence</p>
          <h2>Every place has a source page.</h2>
          <p>
            Each record is checked against one exact page: a government or
            land-manager page, a Recreation.gov listing, a specialist record or
            an operator site. Wikipedia, Wikidata and OpenStreetMap confirm
            identity only.
          </p>
          <p>Records without a positive check are withheld.</p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Peaks</p>
          <h2>
            {PEAKS.length.toLocaleString("en-US")} peak activities across{" "}
            {PEAK_AREAS.length} mountain ranges.
          </h2>
          <p>
            {PEAK_ACTIVITY_COUNTS.byActivity.hike.toLocaleString("en-US")} hikes,{" "}
            {PEAK_ACTIVITY_COUNTS.byActivity.scramble.toLocaleString("en-US")}{" "}
            scrambles,{" "}
            {PEAK_ACTIVITY_COUNTS.byActivity.mountaineering.toLocaleString("en-US")}{" "}
            mountaineering routes and{" "}
            {PEAK_ACTIVITY_COUNTS.byActivity["peak-bagging"].toLocaleString("en-US")}{" "}
            roster objectives. Every one has a source page.
          </p>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col">Peaks</th>
                <th scope="col">Share</th>
              </tr>
            </thead>
            <tbody>
              {coverageRows.map(([label, count]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td data-label="Peaks">{count.toLocaleString("en-US")}</td>
                  <td data-label="Share">{peakShare(count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="page-footnote">
            Ascent labels come from the source&apos;s easiest-route description;
            a blank description is never classified.{" "}
            {areaPeaks.toLocaleString("en-US")} peaks share a range name and have
            a range page.
          </p>
          <div className="form-actions">
            <Link to="/areas" className="button">
              Browse the ranges
            </Link>
          </div>
          <h2>Where the fields come from.</h2>
          <p>
            Names, heights and coordinates come from the NH48.info catalog,
            14ers.com, DoBIH v18, the Adirondack 46ers and the 3500 Club. Each
            peak page links its own source. A sub-summit whose only coordinate
            belongs to a parent article stays unmapped.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing</p>
          <h2>
            {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing places
            on the map.
          </h2>
          <p>
            The count is the crag points, via ferrata routes and alpine
            objectives the globe draws.
          </p>
          <p>
            Crag records come from{" "}
            <a href={CLIMBING_SPOTS_META.sourceUrl} target="_blank" rel="noreferrer">
              {CLIMBING_SPOTS_META.source}
            </a>{" "}
            under {CLIMBING_SPOTS_META.license}. A record keeps its name, parent
            area, coordinates and discipline totals. Browsing starts at the
            top-level areas; a missing style says so.
          </p>
          <ul className="discipline-families">
            {DISCIPLINE_FAMILIES.map((family) => (
              <li key={family.id}>
                <strong>{family.label}</strong>
                <span>{family.disciplines.map(disciplineLabel).join(" · ")}</span>
              </li>
            ))}
          </ul>
          <div className="form-actions">
            <Link to="/climbing" className="button">
              Browse the climbing places
            </Link>
          </div>
        </section>

        <section className="data-card" aria-labelledby="reliability-title">
          <p className="eyebrow">Known gaps</p>
          <h2 id="reliability-title">Unknown stays unknown.</h2>
          <p>
            A missing field is marked, not filled. A whole-degree point keeps its
            page but drives no map position or distance.
          </p>
          <p>
            The global summit identity index is not a published peak layer: only{" "}
            {CATALOGUE_COUNTS.peak.toLocaleString("en-US")} peak activities carry
            a source-stated ascent or roster objective. There are no complete
            route databases for bouldering, ice and mixed, or scrambling.
          </p>
          <dl className="peak-facts">
            {(["current", "aging", "stale", "unknown"] as const).map((value) => (
              <div key={value}>
                <dt>{freshnessLabel(value)}</dt>
                <dd>{freshness[value]}</dd>
              </div>
            ))}
          </dl>
          <p className="page-footnote">
            A checked date records the last time a person looked at the source.
            Sources older than six months are marked “Re-check due”, and older
            than a year “Stale”.
          </p>
          <div className="form-actions">
            <Link to="/places" className="button">
              Browse all places
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
