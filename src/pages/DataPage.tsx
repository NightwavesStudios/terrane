import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import {
  ACTIVITY_GROUP_COUNTS,
  ACTIVITY_META,
} from "../data/activityPlaces";
import { ACTIVITY_GROUP_DEFINITIONS } from "../types/activity";
import { ACTIVITY_PHOTOS_META } from "../data/activityPhotos";
import { LISTS, PEAKS, PLACES } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { MOUNTAIN_PROJECT_STATS } from "../data/mountainProject";
import { WORLD_SUMMITS_META } from "../data/worldSummits";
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
      if (peak.ascent) tally.ascent += 1;
      return tally;
    },
    { coordinates: 0, prominence: 0, range: 0, source: 0, ascent: 0 },
  );
  const areaPeaks = PEAK_AREAS.reduce((total, area) => total + area.count, 0);
  const noRegion = CLIMBING_SPOTS_META.count - CLIMBING_SPOTS_META.withRegion;
  const noStyle = CLIMBING_SPOTS_META.count - CLIMBING_SPOTS_META.withDisciplines;
  const peakShare = (count: number) =>
    `${Math.round((count / PEAKS.length) * 100)}%`;
  const coverageRows: [string, number][] = [
    ["With coordinates", coverage.coordinates],
    ["With prominence", coverage.prominence],
    ["With a recorded range", coverage.range],
    ["With a source link", coverage.source],
    ["With a sourced standard route", coverage.ascent],
  ];
  const worldCheckedAt = new Date(
    WORLD_SUMMITS_META.checkedAt,
  ).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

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
        <section className="data-card" aria-labelledby="catalogue-overview">
          <p className="eyebrow">What is in the catalogue</p>
          <h2 id="catalogue-overview">Four record kinds, sourced separately.</h2>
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
                  <Link to="/climbing">Climbing areas</Link>
                </th>
                <td data-label="Records">
                  {CLIMBING_SPOTS_META.count.toLocaleString("en-US")}
                </td>
                <td data-label="Source">OpenBeta · CC0 1.0</td>
                <td data-label="What it is">
                  Location-only records, browsed from{" "}
                  {CLIMBING_SPOTS_META.roots.toLocaleString("en-US")} top-level
                  areas
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <Link to="/caves">Caves</Link>
                </th>
                <td data-label="Records">
                  {CAVES_META.publishedSystems.toLocaleString("en-US")}
                </td>
                <td data-label="Source">OpenStreetMap · Wikidata</td>
                <td data-label="What it is">
                  Public-access caves, grouped from mapped entrances
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <Link to="/summits">Summits</Link>
                </th>
                <td data-label="Records">
                  {PEAKS.length.toLocaleString("en-US")}
                </td>
                <td data-label="Source">Publisher lists · Wikidata</td>
                <td data-label="What it is">
                  List objectives plus a global summit index
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <Link to="/activities">Outdoor activity places</Link>
                </th>
                <td data-label="Records">
                  {ACTIVITY_META.count.toLocaleString("en-US")}
                </td>
                <td data-label="Source">
                  Named public sources · checked {ACTIVITY_META.checkedAt}
                </td>
                <td data-label="What it is">
                  Eight activity categories: climbing, mountains &amp; trails,
                  caving, paddling, water, cycling &amp; riding, snow &amp;
                  ice, and air. Every place carries an evidence label:
                  independent (named reference or official source) or
                  source-tagged (OpenStreetMap); disciplines without published
                  records are shown but empty. Caving is a view of the cave
                  layer, not a second copy of its records.
                </td>
              </tr>
            </tbody>
          </table>
          <p className="page-footnote">
            Outdoor place coverage by main category:{" "}
            {ACTIVITY_GROUP_DEFINITIONS.map(
              (group) =>
                `${group.label} ${(group.id === "caving" ? CAVES_META.publishedSystems : ACTIVITY_GROUP_COUNTS[group.id]).toLocaleString("en-US")}`,
            ).join(" · ")}
            . Each category is split into the disciplines listed on its page.
            Caving is counted from the cave layer: {CAVES_META.verifiedDestinations}{" "}
            show caves, {CAVES_META.verifiedCaves} other public-access caves and{" "}
            {CAVES_META.guidedCaves} guided caving records, not added again to the{" "}
            {ACTIVITY_META.count.toLocaleString("en-US")} activity places.
          </p>
          <p className="page-footnote">
            A climbing area is a location, not a route list. A cave record is a
            public-access cave, not a survey or an opening-hours check. A summit
            is a sourced objective; the global index is an index, not a complete
            world catalogue. An activity place is a source-backed destination
            with a named source, an evidence label and an access caveat, not a
            route guide or a tour. Where a specialist, official or encyclopaedia
            link exists it is offered for planning; the OpenStreetMap element is
            kept for audit and is never the outbound destination. {" "}
            {ACTIVITY_PHOTOS_META.count.toLocaleString("en-US")} activity
            places carry a photograph of the place itself; the rest show no
            image rather than a category illustration. The global Search link searches all activity places,
            summits, climbing areas, caves, ranges and lists.
          </p>
        </section>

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
            {PEAK_AREAS.length} mountain ranges.
          </h2>
          <p>
            Every summit has a named source. Publisher-list objectives come
            from complete lists; the remaining{" "}
            {WORLD_SUMMITS_META.count.toLocaleString("en-US")} come from a global
            Wikidata index of mountains with at least{" "}
            {WORLD_SUMMITS_META.minimumProminenceM} m of recorded prominence.
            The index adds reach, not access or route verification.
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
            Standard-route labels are the source&apos;s own easiest-route
            description, classified as hike, scramble or mountaineering.{" "}
            {WORLD_SUMMITS_META.withAscent.toLocaleString("en-US")} of the
            global index records carry one; the rest stay unclassified because
            the source is blank or ambiguous.
          </p>
          <p>
            {areaPeaks.toLocaleString("en-US")} summits share a range name with
            another summit and have a range page. Names are source values, not
            surveyed boundaries.
          </p>
          <div className="form-actions">
            <Link to="/areas" className="button">
              Browse the ranges
            </Link>
          </div>
        </section>

        <section className="data-card">
          <p className="eyebrow">Global summit index</p>
          <h2>
            {WORLD_SUMMITS_META.count.toLocaleString("en-US")} mountains beyond
            the lists.
          </h2>
          <p>
            Generated from{" "}
            <a
              href={WORLD_SUMMITS_META.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Wikidata
            </a>{" "}
            under {WORLD_SUMMITS_META.license}: every mountain with a recorded
            prominence of at least {WORLD_SUMMITS_META.minimumProminenceM} m, a
            coordinate, an elevation and a country, across{" "}
            {WORLD_SUMMITS_META.countries} countries and{" "}
            {WORLD_SUMMITS_META.ranges} recorded ranges. Published-list
            identities are excluded first, so one summit never has two records.
          </p>
          <p>
            {WORLD_SUMMITS_META.withRoute.toLocaleString("en-US")} records keep
            the English Wikipedia easiest-route description;{" "}
            {WORLD_SUMMITS_META.withAscent.toLocaleString("en-US")} are
            classified ({WORLD_SUMMITS_META.routes.hike} hike,{" "}
            {WORLD_SUMMITS_META.routes.scramble} scramble,{" "}
            {WORLD_SUMMITS_META.routes.mountaineering} mountaineering). A blank
            field stays unknown. Read {worldCheckedAt}.
          </p>
          <p>
            This is an index, not a survey: no access, closure, permit,
            protection or cultural-sensitivity check was made, and elevation
            and prominence are community values rather than surveyed heights.
            Antarctica is absent because the published model requires a country
            statement and the source items do not carry one.
          </p>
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
            Each peak page links its source. Sub-summits whose only published
            coordinate belongs to a parent article are left unmapped rather than
            stacked on one point.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing disciplines</p>
          <h2>Summits, climbing areas, caves and one rock list.</h2>
          <p>
            The catalogue holds summits, a location-only climbing index,
            public-access caves and one editorial rock route list.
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
            A discipline appears only where sourced records exist. Browse by
            activity to see the places that can support it, not a promise that
            conditions or access are current.
          </p>
          <div className="form-actions">
            <Link to="/climbing" className="button">
              Open the catalogue
            </Link>
          </div>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing areas</p>
          <h2>
            {CLIMBING_SPOTS_META.count.toLocaleString("en-US")} climbing
            locations.
          </h2>
          <p>
            Generated from{" "}
            <a href={CLIMBING_SPOTS_META.sourceUrl} target="_blank" rel="noreferrer">
              {CLIMBING_SPOTS_META.source}
            </a>
            , published under {CLIMBING_SPOTS_META.license}. Every record keeps
            its name, hierarchy, coordinates, source key and OpenBeta&apos;s
            discipline totals;{" "}
            {CLIMBING_SPOTS_META.mountainProjectLinked.toLocaleString("en-US")}{" "}
            records with a Mountain Project area id link straight there. The
            catalogue covers {CLIMBING_SPOTS_META.countries} countries and
            refreshes daily.
          </p>
          <p>
            Every usable OpenBeta record that passes the admission audit is
            published with an evidence label.{" "}
            {CLIMBING_SPOTS_META.verified.toLocaleString("en-US")} records are
            independently verified by an exact English Wikipedia article whose
            Wikidata item is within 2 km and whose categories identify a
            climbing area or a climbable landform.{" "}
            {CLIMBING_SPOTS_META.recorded.toLocaleString("en-US")} have a
            recorded climb under the area or a descendant;{" "}
            {CLIMBING_SPOTS_META.activityContainers.toLocaleString("en-US")}{" "}
            contain activity only in a sub-area.{" "}
            {CLIMBING_SPOTS_META.sourceOnly.toLocaleString("en-US")} are
            source-only: a directly linked Mountain Project area or an active
            hierarchy container, but OpenBeta records no climb total on the row
            itself, so they are not called verified. A missing climb total is
            not a claim that the area is closed or unclimbable.{" "}
            {CLIMBING_SPOTS_META.suppressed.toLocaleString("en-US")} source
            records are quarantined: known closure/private/no-access,
            facility/tour-product rows and synthetic source rows with no
            directory or activity evidence. They stay in the source shards as
            audit code 0 with no public page, not deleted. Verification is
            identity evidence, not a booking, access, route or safety check.
          </p>
          <p>
            The layer is location-only: no route, grade or description, and
            mountainproject.com is never crawled or copied. A header photograph
            comes from Wikimedia Commons only on a verified record, with its
            author and licence; the rest use a clearly labelled climbing-area
            illustration rather than a nearby or parent-area image. Browsing
            starts at the{" "}
            {CLIMBING_SPOTS_META.roots.toLocaleString("en-US")} published
            top-level areas;{" "}
            {CLIMBING_SPOTS_META.withDisciplines.toLocaleString("en-US")}{" "}
            records carry a style, and the rest say it is not recorded rather
            than guessing.
          </p>
          <div className="form-actions">
            <Link to="/climbing" className="button">
              Browse the climbing areas
            </Link>
          </div>
        </section>

        <section className="data-card">
          <p className="eyebrow">Caves</p>
          <h2>
            {CAVES_META.publishedSystems.toLocaleString("en-US")} caves open to
            the public.
          </h2>
          <p>
            Generated from OpenStreetMap&apos;s{" "}
            <code>natural=cave_entrance</code> records via{" "}
            <a
              href={CAVES_META.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              Cave World Map&apos;s monthly extract
            </a>
            , published under {CAVES_META.license}. The snapshot holds{" "}
            {CAVES_META.count.toLocaleString("en-US")} entrances in{" "}
            {CAVES_META.countries} countries, grouped into{" "}
            {CAVES_META.systems.toLocaleString("en-US")} source records. Public
            access is checked against Wikidata&apos;s show-cave class and explicit
            visitor text, under CC0 1.0, checked {CAVES_META.accessCheckedAt}.
          </p>
          <p>
            The audit publishes {CAVES_META.publishedCount.toLocaleString("en-US")}{" "}
            entrances in {CAVES_META.publishedSystems.toLocaleString("en-US")}{" "}
            records across {CAVES_META.publishedCountries} countries:{" "}
            {CAVES_META.verifiedDestinations.toLocaleString("en-US")} with
            destination evidence, {CAVES_META.verifiedCaves.toLocaleString("en-US")}{" "}
            with a credible cave identity and{" "}
            {CAVES_META.guidedCaves.toLocaleString("en-US")} with guided caving
            evidence. {CAVES_META.showCaveLinked.toLocaleString("en-US")}{" "}
            show caves match an existing entrance;{" "}
            {CAVES_META.showCaveAdded.toLocaleString("en-US")} were added from
            Wikidata because the OSM extract had no entrance within 2 km, and{" "}
            {CAVES_META.showCaveUnresolved.toLocaleString("en-US")} stay
            unresolved rather than merged with a nearby cave.
          </p>
          <p>
            Entrances share a record by Wikipedia or Wikidata item, or by name
            within 2 km in one country. This is an index, not a survey: no
            difficulty, length or depth, and no claim that a show cave is open
            today. Access evidence is not a booking or permission to enter;
            check the operator and the land manager, and go with trained cavers.
            Where the record names a Wikidata item or Wikipedia article with a
            Commons photograph, the page shows it with the author and licence; a
            record without one shows a clearly labelled cave illustration.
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
            A climbing area enters only when an open source publishes it; the
            daily sync cannot invent the missing ids.
          </p>
        </section>

        <section className="data-card" aria-labelledby="reliability-title">
          <p className="eyebrow">Reliability</p>
          <h2 id="reliability-title">Unknown stays unknown.</h2>
          <p>
            A record is kept when a field is missing; the catalogue marks the gap
            instead of filling it. These are measured from the published climbing
            area snapshot, not estimated.
          </p>
          <dl className="peak-facts">
            <div>
              <dt>Usable coordinates</dt>
              <dd>
                {CLIMBING_SPOTS_META.mappedCoordinates.toLocaleString("en-US")}{" "}
                of {CLIMBING_SPOTS_META.count.toLocaleString("en-US")}
              </dd>
            </div>
            <div>
              <dt>Whole-degree coordinates</dt>
              <dd>
                {CLIMBING_SPOTS_META.coarseCoordinates.toLocaleString("en-US")}
              </dd>
            </div>
            <div>
              <dt>0,0 coordinates</dt>
              <dd>
                {CLIMBING_SPOTS_META.missingCoordinates.toLocaleString("en-US")}
              </dd>
            </div>
            <div>
              <dt>Without a region</dt>
              <dd>{noRegion.toLocaleString("en-US")}</dd>
            </div>
            <div>
              <dt>Without a style</dt>
              <dd>{noStyle.toLocaleString("en-US")}</dd>
            </div>
            <div>
              <dt>Independently verified</dt>
              <dd>
                {CLIMBING_SPOTS_META.verified.toLocaleString("en-US")}{" "}
                of {CLIMBING_SPOTS_META.count.toLocaleString("en-US")}
              </dd>
            </div>
            <div>
              <dt>Source-only, no recorded climb</dt>
              <dd>
                {CLIMBING_SPOTS_META.sourceOnly.toLocaleString("en-US")}
              </dd>
            </div>
          </dl>
          <p>
            Whole-degree points such as 54, -2 and 0,0 placeholders keep their
            pages and hierarchy, but not a globe position or distance.
            Only the{" "}
            {CLIMBING_SPOTS_META.mappedCoordinates.toLocaleString("en-US")}{" "}
            records with a usable point drive distance and nearby results.
          </p>
          <p>
            Country labels use common English names; the source value stays in
            the snapshot. Repeated place names are not merged.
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
            The global summit index is not a complete peak catalogue: it is
            bounded at {WORLD_SUMMITS_META.minimumProminenceM} m of recorded
            prominence, so lower hills and badly tagged peaks are absent. The
            activity layer combines {ACTIVITY_META.curatedCount.toLocaleString("en-US")}{" "}
            hand-reviewed records with {ACTIVITY_META.generatedCount.toLocaleString("en-US")}{" "}
            OpenStreetMap records;{" "}
            {ACTIVITY_META.quarantinedCount.toLocaleString("en-US")} generic-name
            records are quarantined from search and listings. It is still not a
            complete world inventory
            of every trail, river or break. The build still has no
            complete route databases for bouldering, ice and mixed, scrambling
            or cave exploration, and no sourced camping or natural-landmark layers.
            The counts above describe what is published now, not worldwide
            completeness.
          </p>
          <div className="form-actions">
            <Link to="/places" className="button">
              Browse all places
            </Link>
            <Link to="/summits" className="button button--bright">
              Browse the summits
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
