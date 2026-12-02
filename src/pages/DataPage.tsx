import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { LISTS, PEAKS, PLACES } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { MOUNTAIN_PROJECT_STATS } from "../data/mountainProject";
import { DISCIPLINE_FAMILIES, disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel, type Freshness } from "../lib/freshness";
import { PEAK_AREAS } from "../lib/peakAreas";

export default function DataPage() {
  const mountainProjectCoverage = Math.round(
    (CLIMBING_SPOTS_META.mountainProjectLinked / MOUNTAIN_PROJECT_STATS.areas) *
      100,
  );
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
      if (peak.osmUrl) tally.osm += 1;
      return tally;
    },
    { coordinates: 0, prominence: 0, range: 0, source: 0, osm: 0 },
  );
  const areaPeaks = PEAK_AREAS.reduce((total, area) => total + area.count, 0);
  const peakShare = (count: number) =>
    `${Math.round((count / PEAKS.length) * 100)}%`;
  const coverageRows: [string, number][] = [
    ["With coordinates", coverage.coordinates],
    ["With prominence", coverage.prominence],
    ["With a recorded range", coverage.range],
    ["With a source link", coverage.source],
    ["With an OpenStreetMap link", coverage.osm],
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
        description="Where every list, place, height and coordinate came from."
      />

      <div className="data-layout">
        <section className="data-card">
          <p className="eyebrow">The published lists</p>
          <h2>{LISTS.length} lists, distinct rule sets.</h2>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">List</th>
                <th scope="col">Members</th>
                <th scope="col">Publisher / edition</th>
                <th scope="col">Rule note</th>
              </tr>
            </thead>
            <tbody>
              {LISTS.map((list) => (
                <tr key={list.id}>
                  <th scope="row">
                    <Link to={`/lists/${list.slug}`}>{list.title}</Link>
                    <br />
                    <small>
                      {list.subject === "route" ? "Route list" : "Peak list"}
                    </small>
                  </th>
                  <td data-label="Members">{list.objectives.length}</td>
                  <td data-label="Publisher">
                    <a href={list.sourceUrl} target="_blank" rel="noreferrer">
                      {list.publisher}
                    </a>
                    <br />
                    {list.edition}
                    {list.license ? (
                      <>
                        <br />
                        <small>{list.license}</small>
                      </>
                    ) : null}
                  </td>
                  <td data-label="Rule note">{list.rules}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Terrane is not the official record for any publisher list;
            membership and rules belong to the publisher.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Summit coverage</p>
          <h2>
            {PEAKS.length.toLocaleString("en-US")} summit objectives,{" "}
            {PEAK_AREAS.length} catalogue areas.
          </h2>
          <p>
            Every summit record is a membership of a publisher list. There is no
            independent global peak layer: a summit that no published list
            includes is not in the catalogue.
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
                  <td data-label="Peaks">
                    {count.toLocaleString("en-US")}
                  </td>
                  <td data-label="Share">{peakShare(count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            {areaPeaks.toLocaleString("en-US")} peaks share a range name with at
            least one other mapped peak, so they have an area page; a
            single-peak range name has none. Area names are the range values the
            sources record, not surveyed boundaries.
          </p>
          <div className="form-actions">
            <Link to="/areas" className="button">
              Browse the areas
            </Link>
          </div>
        </section>

        <section className="data-card">
          <p className="eyebrow">Peak facts</p>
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
          <p>
            Each peak page links its source. For the UIAA sub-summits whose
            parent article is the only published coordinate, the coordinate is
            used once for the parent record and the other sub-summits are
            deliberately left unmapped rather than placed on the same point.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing disciplines</p>
          <h2>Summits, spots, caves and one rock list.</h2>
          <p>
            The catalogue holds summit objectives, a location-only climbing spot
            index, audited cave records and one editorial rock route list.
          </p>
          <ul className="discipline-families">
            {DISCIPLINE_FAMILIES.map((family) => (
              <li key={family.id}>
                <strong>{family.label}</strong>
                <span>{family.disciplines.map(disciplineLabel).join(" · ")}</span>
              </li>
            ))}
          </ul>
          <p>
            A discipline appears only where the catalogue has sourced records
            for it. The private log records a style for every climb and accepts
            custom climbs such as boulder problems, crag routes and cave trips;
            those entries are personal, not catalogue facts, and do not change
            peak-list progress.
          </p>
          <div className="form-actions">
            <Link to="/places" className="button">
              Open the catalogue
            </Link>
          </div>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing spots</p>
          <h2>
            {CLIMBING_SPOTS_META.count.toLocaleString("en-US")} climbing
            locations.
          </h2>
          <p>
            The spot catalogue is generated from{" "}
            <a href={CLIMBING_SPOTS_META.sourceUrl} target="_blank" rel="noreferrer">
              {CLIMBING_SPOTS_META.source}
            </a>
            , whose climbing data is published under {CLIMBING_SPOTS_META.license}.
            Every record keeps the place name, hierarchy, coordinates, a source
            key and OpenBeta&apos;s discipline totals. Records with a Mountain
            Project area id link straight to that area; the rest link to a
            search for the name. The catalogue covers {CLIMBING_SPOTS_META.countries}{" "}
            countries and is refreshed by a daily GitHub workflow.
          </p>
          <p>
            OpenBeta aggregates the styles recorded under each area, so the
            catalogue names what the climbing is instead of stopping at
            &ldquo;climbing spot.&rdquo;{" "}
            {CLIMBING_SPOTS_META.withDisciplines.toLocaleString("en-US")} records
            carry at least one of trad, sport, bouldering, ice, mixed, alpine,
            aid or top rope. The rest say the style is not recorded rather than
            guessing it.
          </p>
          <p>
            The layer is location-only: no route, grade, description or photo is
            imported. mountainproject.com is never crawled; area ids come from
            OpenBeta&apos;s open dataset.
          </p>
          <div className="form-actions">
            <Link to="/places" className="button">
              Open the climbing spots
            </Link>
          </div>
        </section>

        <section className="data-card">
          <p className="eyebrow">Caves</p>
          <h2>
            {CAVES_META.publishedSystems.toLocaleString("en-US")} audited cave
            records.
          </h2>
          <p>
            The cave layer is generated from OpenStreetMap&apos;s{" "}
            <code>natural=cave_entrance</code> records, read from{" "}
            <a
              href={CAVES_META.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Cave World Map&apos;s monthly extract
            </a>{" "}
            and published under {CAVES_META.license}. The raw snapshot holds{" "}
            {CAVES_META.count.toLocaleString("en-US")} entrances across{" "}
            {CAVES_META.countries} countries, grouped into{" "}
            {CAVES_META.systems.toLocaleString("en-US")} source records. A
            deterministic audit publishes {CAVES_META.publishedCount.toLocaleString("en-US")}{" "}
            entrances across {CAVES_META.publishedCountries} countries:{" "}
            {CAVES_META.verifiedDestinations.toLocaleString("en-US")} carry
            destination evidence and{" "}
            {CAVES_META.verifiedCaves.toLocaleString("en-US")} have a credible
            cave identity without destination evidence. Unnamed, generic,
            no-stable-id, duplicate-coordinate, uncertain-group and sensitive
            records stay in the source shards but are not published.
          </p>
          <p>
            Entrances share a cave record when they share a Wikipedia or
            Wikidata item, or a name within 2 km in the same country;{" "}
            {CAVES_META.multiEntrance.toLocaleString("en-US")} source records
            have more than one mapped entrance. The grouping is derived, not a
            survey. This is a cave index, not a route list: it does not carry
            access status, difficulty, length, depth, photographs or interior
            descriptions. Website, operator, opening hours, phone, address and
            wheelchair appear only when OpenStreetMap tags them. Audit labels
            are automated evidence triage, not human field verification or a
            safety claim. An entrance on OpenStreetMap is not permission to
            enter: caves can be gated, protected, seasonally closed or
            dangerous. Check the land manager and go with trained cavers.
          </p>
          <div className="form-actions">
            <Link to="/caves" className="button">
              Open the caves
            </Link>
          </div>
        </section>

        <section className="data-card">
          <p className="eyebrow">Coverage check</p>
          <h2>
            {CLIMBING_SPOTS_META.mountainProjectLinked.toLocaleString("en-US")}{" "}
            of {MOUNTAIN_PROJECT_STATS.areas.toLocaleString("en-US")} Mountain
            Project areas ({mountainProjectCoverage}%).
          </h2>
          <p>
            Mountain Project&apos;s{" "}
            <a
              href={MOUNTAIN_PROJECT_STATS.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              published site statistics
            </a>{" "}
            report {MOUNTAIN_PROJECT_STATS.areas.toLocaleString("en-US")} areas
            and {MOUNTAIN_PROJECT_STATS.routes.toLocaleString("en-US")} routes,
            checked {MOUNTAIN_PROJECT_STATS.checkedAt}. OpenBeta&apos;s public
            statistics report 42,602 crags; the rest of Mountain Project&apos;s
            tree is not in the open dataset.
          </p>
          <p>
            A spot enters only when an open source publishes it; the daily sync
            cannot invent the missing ids.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Freshness</p>
          <h2>Place source freshness.</h2>
          <p>
            A checked date records the last time a person looked at the source;
            it is not a permanent guarantee. Place sources older than six months
            are marked “Re-check due”, and older than a year “Stale”. Nothing is
            silently refreshed.
          </p>
          <dl className="peak-facts">
            {(
              ["current", "aging", "stale", "unknown"] as const
            ).map((value) => (
              <div key={value}>
                <dt>{freshnessLabel(value)}</dt>
                <dd>{freshness[value]}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="data-card">
          <p className="eyebrow">Current boundary</p>
          <h2>What is not here yet.</h2>
          <p>
            This build does not yet contain a global peak catalogue or complete
            route databases for bouldering, ice and mixed, scrambling or cave
            trips. It also has no sourced layers for trails, camping, water or
            natural landmarks. Those enter only when a source, licence, identity
            and review path exist. The counts above describe what is published
            now, not worldwide completeness.
          </p>
          <div className="form-actions">
            <Link to="/progress" className="button">
              Your record
            </Link>
            <Link to="/peaks" className="button button--bright">
              Browse the summits
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
