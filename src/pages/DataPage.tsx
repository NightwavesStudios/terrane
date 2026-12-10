import { Link } from "react-router-dom";
import adventureAccessRaw from "../../data/adventure-projects-access.json";
import PageHeader from "../components/PageHeader";
import { ACTIVITY_META } from "../data/activityPlaces";
import { ACTIVITY_GROUP_DEFINITIONS } from "../types/activity";
import { ACTIVITY_PHOTOS_META } from "../data/activityPhotos";
import trailMetaRaw from "../../data/activity-trails-meta.json";
import { PEAKS, PEAK_ACTIVITY_COUNTS, PLACES } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import DoabilityBanner from "../components/DoabilityBanner";
import { DISCIPLINE_FAMILIES, disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel, type Freshness } from "../lib/freshness";
import { PEAK_AREAS } from "../lib/peakAreas";
import { CATALOGUE_COUNTS, catalogueGroupTabCount } from "../lib/catalogueCounts";

const ADVENTURE_ACCESS = adventureAccessRaw as {
  checkedAt: string;
  sources: Array<{
    id: string;
    label: string;
    docsUrl: string;
    endpoint: string;
    keyEnv: string;
    keyPresent: boolean;
    access: string;
    recordCount: number;
    response: { status: number; statusText: string } | null;
    note: string;
  }>;
};

const ADVENTURE_ACCESS_LABELS: Record<string, string> = {
  available: "Key accepted",
  "credential-required": "Credential required",
  forbidden: "Forbidden",
  "endpoint-retired": "Endpoint retired",
  "rate-limited": "Rate limited",
  "network-error": "Network error",
  "unexpected-response": "Unexpected response",
};

const TRAIL_META = trailMetaRaw as {
  checkedAt: string;
  trails: number;
  routes: number;
  points: number;
  route: {
    slug: string;
    name: string;
    states: number;
    distanceKm: number;
  } | null;
};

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
          <h2 id="catalogue-overview">Four kinds of place.</h2>
          <DoabilityBanner />
          <p className="page-footnote">
            The counts describe the published catalogue. Every source check is
            in the{" "}
            <a
              href={`${import.meta.env.BASE_URL}data/poi-doability-report.md`}
              target="_blank"
              rel="noreferrer"
            >
              source report
            </a>
            .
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
                  <Link to="/caves">Caves</Link>
                </th>
                <td data-label="Records">
                  {CATALOGUE_COUNTS.cave.toLocaleString("en-US")}
                </td>
                <td data-label="Source">OpenStreetMap · Wikidata</td>
                <td data-label="What it is">Public-access caves with mapped entrances</td>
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
              <tr>
                <th scope="row">
                  <Link to="/activities">Outdoor activity places</Link>
                </th>
                <td data-label="Records">
                  {CATALOGUE_COUNTS.activity.toLocaleString("en-US")}
                </td>
                <td data-label="Source">
                  Named public sources · checked {ACTIVITY_META.checkedAt}
                </td>
                <td data-label="What it is">
                  Seven activity categories, from climbing to air sports. Each
                  place is independent or source-tagged (OpenStreetMap). Caving
                  is a view of the cave layer, not a second copy.
                </td>
              </tr>
            </tbody>
          </table>
          <p className="page-footnote">
            Activity places by category:{" "}
            {ACTIVITY_GROUP_DEFINITIONS.map(
              (group) =>
                `${group.label} ${catalogueGroupTabCount(group.id).toLocaleString("en-US")}`,
            ).join(" · ")}
            . Climbing places and peaks are separate layers, so they are not
            part of this breakdown.
          </p>
          <p className="page-footnote">
            {ACTIVITY_PHOTOS_META.count.toLocaleString("en-US")} activity places
            have a photograph of the place; the rest show no image.{" "}
            {TRAIL_META.trails.toLocaleString("en-US")} places also carry a
            clickable OpenStreetMap trail line (ODbL 1.0).
            {TRAIL_META.route ? (
              <>
                {" "}
                The{" "}
                <Link to={`/trails/${TRAIL_META.route.slug}`}>
                  {TRAIL_META.route.name}
                </Link>{" "}
                is one line across {TRAIL_META.route.states} states, not a
                state-by-state count.
              </>
            ) : null}
          </p>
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
          <p>
            Records without a positive check are withheld. The weekly report
            lists dead, blocked, closed and private sources so they can be
            repaired.
          </p>
          <pre className="data-command">
            <code>npm run verify:doability</code>
          </pre>
        </section>

        <section className="data-card" id="adventure-projects">
          <p className="eyebrow">Adventure Projects</p>
          <h2>Five sources, no shared records.</h2>
          <p>
            A live probe on {ADVENTURE_ACCESS.checkedAt.slice(0, 10)} called the
            documented API for each source.{" "}
            {ADVENTURE_ACCESS.sources.some((source) => source.keyPresent)
              ? `${ADVENTURE_ACCESS.sources.filter((source) => source.keyPresent).length} of ${ADVENTURE_ACCESS.sources.length} keys were present.`
              : "No key is present in this build, so each endpoint returned an access error."}{" "}
            These are API results, not counts borrowed from another dataset.
          </p>
          <table className="source-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>API result</th>
                <th>Ingested</th>
              </tr>
            </thead>
            <tbody>
              {ADVENTURE_ACCESS.sources.map((source) => {
                const count =
                  ACTIVITY_META.adventureProjectCounts[source.id] ?? 0;
                const status = source.response
                  ? `${source.response.status} ${ADVENTURE_ACCESS_LABELS[source.access] ?? source.access}`
                  : ADVENTURE_ACCESS_LABELS[source.access] ?? source.access;
                return (
                  <tr key={source.id}>
                    <td>
                      <a href={source.docsUrl} target="_blank" rel="noreferrer">
                        {source.label}
                      </a>
                      <small>{source.keyEnv}</small>
                    </td>
                    <td>{status}</td>
                    <td>{count.toLocaleString("en-US")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="page-footnote">
            Keys come from MOUNTAIN_PROJECT_API_KEY, MTB_PROJECT_API_KEY,
            POWDER_PROJECT_API_KEY, HIKING_PROJECT_API_KEY and
            TRAIL_RUN_PROJECT_API_KEY. The API was deprecated in 2020.
          </p>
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
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">NH 48</th>
                <th scope="col">Colorado 14ers</th>
                <th scope="col">Munros</th>
                <th scope="col">ADK 46</th>
                <th scope="col">Catskills</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Name</th>
                <td data-label="NH 48">NH48.info catalog</td>
                <td data-label="Colorado 14ers">
                  14ers.com; NGS 2024 name changes reflected
                </td>
                <td data-label="Munros">DoBIH v18</td>
                <td data-label="ADK 46">Wikipedia / Adirondack 46ers</td>
                <td data-label="Catskills">Catskill Hiker / 3500 Club</td>
              </tr>
              <tr>
                <th scope="row">Coordinates</th>
                <td data-label="NH 48">OpenStreetMap via NH48.info</td>
                <td data-label="Colorado 14ers">14ers.com peak pages</td>
                <td data-label="Munros">DoBIH v18 latitude/longitude</td>
                <td data-label="ADK 46">Wikipedia coordinates</td>
                <td data-label="Catskills">Catskill Hiker coordinates</td>
              </tr>
              <tr>
                <th scope="row">Elevation</th>
                <td data-label="NH 48">USGS GNIS via NH48.info</td>
                <td data-label="Colorado 14ers">NGS 2024 / 5280 table</td>
                <td data-label="Munros">DoBIH v18 height</td>
                <td data-label="ADK 46">Club/Wikipedia height</td>
                <td data-label="Catskills">Catskill Hiker height</td>
              </tr>
              <tr>
                <th scope="row">Prominence</th>
                <td data-label="NH 48">USGS GNIS via NH48.info</td>
                <td data-label="Colorado 14ers">14ers.com peak pages</td>
                <td data-label="Munros">DoBIH v18 drop</td>
                <td data-label="ADK 46">Wikipedia prominence</td>
                <td data-label="Catskills">Not supplied</td>
              </tr>
              <tr>
                <th scope="row">Membership</th>
                <td data-label="NH 48">AMC, 2026 edition</td>
                <td data-label="Colorado 14ers">
                  14ers.com named list; CMC 54 noted
                </td>
                <td data-label="Munros">SMC 282 list</td>
                <td data-label="ADK 46">Adirondack 46ers</td>
                <td data-label="Catskills">3500 Club 33 current</td>
              </tr>
            </tbody>
          </table>
          <p className="page-footnote">
            Each peak page links its source. Sub-summits whose only coordinate
            belongs to a parent article stay unmapped.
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

        <section className="data-card">
          <p className="eyebrow">Caves</p>
          <h2>
            {CATALOGUE_COUNTS.cave.toLocaleString("en-US")} caves open to the
            public.
          </h2>
          <p>
            Generated from OpenStreetMap&apos;s{" "}
            <code>natural=cave_entrance</code> records via{" "}
            <a href={CAVES_META.sourceUrl} target="_blank" rel="noreferrer">
              Cave World Map&apos;s monthly extract
            </a>
            , published under {CAVES_META.license}. Public access is checked
            against Wikidata and visitor text, checked{" "}
            {CAVES_META.accessCheckedAt}.
          </p>
          <p>
            Entrances share a record by Wikipedia item or by name within 2 km in
            one country. This is an index: no difficulty, length or depth, and no
            claim that a cave is open today.
          </p>
          <div className="form-actions">
            <Link to="/caves" className="button">
              Open the caves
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
            route databases for bouldering, ice and mixed, scrambling or cave
            exploration, and no camping or natural-landmark layers.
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
