import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import { PLACES } from "../data/places";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import DoabilityBanner from "../components/DoabilityBanner";
import { DISCIPLINE_FAMILIES, disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel, type Freshness } from "../lib/freshness";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";
import { fixedPageMeta } from "../lib/siteMeta";
import { SURF_BREAK_COUNT, SURF_REGION } from "../lib/surfing";

export default function DataPage() {
  const placeSources = PLACES.flatMap((place) => place.sources);
  const freshness = placeSources.reduce<Record<Freshness, number>>(
    (counts, source) => {
      counts[freshnessFor(source.verifiedAt)] += 1;
      return counts;
    },
    { current: 0, aging: 0, stale: 0, unknown: 0 },
  );
  return (
    <div className="content-page">
      <PageMetaTags meta={fixedPageMeta("/about/data")} />
      <PageHeader
        eyebrow="About / Data"
        title={
          <>
            Data &amp; <span className="display-italic">sources.</span>
          </>
        }
        description="Where the data comes from."
      />

      <div className="data-layout">
        <section className="data-card" id="catalogue-overview" aria-labelledby="catalogue-overview">
          <p className="eyebrow">Catalogue</p>
          <h2 id="catalogue-overview">One kind of place.</h2>
          <DoabilityBanner />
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
                  <Link to="/water">Surf breaks</Link>
                </th>
                <td data-label="Records">
                  {SURF_BREAK_COUNT.toLocaleString("en-US")}
                </td>
                <td data-label="Source">OpenStreetMap</td>
                <td data-label="What it is">
                  Named breaks with a takeoff point, in {SURF_REGION}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="data-card" id="doability">
          <p className="eyebrow">Evidence</p>
          <h2>Every place has a source page.</h2>
          <p>
            Each record is checked against one exact page: a land manager, a
            Recreation.gov listing, a specialist record or an operator site.
            Wikipedia, Wikidata and OpenStreetMap confirm identity only.
          </p>
          <p>Records without a positive check are withheld.</p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing</p>
          <h2>
            {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing places
            on the map.
          </h2>
          <p>
            Crag records come from{" "}
            <a href={CLIMBING_SPOTS_META.sourceUrl} target="_blank" rel="noreferrer">
              {CLIMBING_SPOTS_META.source}
            </a>{" "}
            under {CLIMBING_SPOTS_META.license}. A record keeps its name, parent
            area, coordinates and style totals.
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
              Browse climbing places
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
            There are no complete route databases for bouldering, ice and mixed,
            or scrambling.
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
            A source older than six months is marked “Re-check due”; older than
            a year, “Stale”.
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
