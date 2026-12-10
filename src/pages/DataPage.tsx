import { Link } from "react-router-dom";
import adventureAccessRaw from "../../data/adventure-projects-access.json";
import PageHeader from "../components/PageHeader";
import {
  ACTIVITY_META,
} from "../data/activityPlaces";
import { ACTIVITY_GROUP_DEFINITIONS } from "../types/activity";
import { ACTIVITY_PHOTOS_META } from "../data/activityPhotos";
import trailMetaRaw from "../../data/activity-trails-meta.json";
import {
  LISTS,
  PEAKS,
  PEAK_ACTIVITY_COUNTS,
  PLACES,
} from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import DoabilityBanner from "../components/DoabilityBanner";
import { DISCIPLINE_FAMILIES, disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel, type Freshness } from "../lib/freshness";
import { PEAK_AREAS } from "../lib/peakAreas";
import {
  CATALOGUE_COUNTS,
  catalogueGroupTabCount,
} from "../lib/catalogueCounts";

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
  const areaPeaks = PEAK_AREAS.reduce(
    (total, area) => total + area.count,
    0,
  );
  const peakShare = (count: number) =>
    `${Math.round((count / PEAKS.length) * 100)}%`;
  const coverageRows: [string, number][] = [
    ["With coordinates", coverage.coordinates],
    ["With prominence", coverage.prominence],
    ["With a recorded range", coverage.range],
    ["With a source link", coverage.source],
    ["With a source-stated ascent route", coverage.ascent],
    [
      "With a publisher-list peak-bagging objective",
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
        description="Where every list, place, height and coordinate came from."
      />

      <div className="data-layout">
        <section className="data-card" id="catalogue-overview" aria-labelledby="catalogue-overview">
          <p className="eyebrow">What is in the catalogue</p>
          <h2 id="catalogue-overview">Four record kinds, sourced separately.</h2>
          <DoabilityBanner />
          <p className="page-footnote">
            The counts below describe the published catalogue. The map, search
            and every place page render these records. The operator report with
            every source check is published as{" "}
            <a
              href={`${import.meta.env.BASE_URL}data/poi-doability-report.md`}
              target="_blank"
              rel="noreferrer"
            >
              poi-doability-report.md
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
                  Mapped crag points, ferrata routes and alpine objectives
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
                <td data-label="What it is">
                  Public-access caves, grouped from mapped entrances
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <Link to="/summits">Peak activities</Link>
                </th>
                <td data-label="Records">
                  {PEAKS.length.toLocaleString("en-US")}
                </td>
                <td data-label="Source">Publisher lists · Wikidata · source-stated ascent routes</td>
                <td data-label="What it is">
                  Peak activities with a source-stated ascent route or a
                  publisher-list peak-bagging objective; identity-only summits
                  are excluded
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
                  Seven activity categories: climbing, mountains &amp; trails,
                  caving, water, cycling &amp; riding, snow &amp; ice, and air
                  sports. Every place carries an evidence label:
                  independent (named reference or official source) or
                  source-tagged (OpenStreetMap); disciplines without published
                  records are shown but empty. Caving is a view of the cave
                  layer, not a second copy of its records.
                </td>
              </tr>
            </tbody>
          </table>
          <p className="page-footnote">
            Outdoor activity place coverage by main category (caving from the
            cave layer):{" "}
            {ACTIVITY_GROUP_DEFINITIONS.map(
              (group) =>
                `${group.label} ${catalogueGroupTabCount(group.id).toLocaleString("en-US")}`,
            ).join(" · ")}
            . Each activity category is split into the disciplines listed on its
            page. Climbing areas and peak activities are separate catalogue
            layers, so they are not part of this activity-place breakdown.
            Caving has no separate activity records; its {" "}
            {CATALOGUE_COUNTS.cave.toLocaleString("en-US")} public-access cave
            systems are counted from the cave layer and are not added again to
            the {" "}
            {CATALOGUE_COUNTS.activity.toLocaleString("en-US")} activity places.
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
            image rather than a category illustration. The global Search link
            searches all activity places, peak activities, climbing areas,
            caves, ranges and lists.
          </p>
          <p className="page-footnote">
            {TRAIL_META.trails.toLocaleString("en-US")} activity places also
            carry a clickable trail line from OpenStreetMap (ODbL 1.0).{" "}
            {TRAIL_META.route ? (
              <>
                The{" "}
                <Link to={`/trails/${TRAIL_META.route.slug}`}>
                  {TRAIL_META.route.name}
                </Link>{" "}
                is one line across {TRAIL_META.route.states} states, not a
                state-by-state POI count.
              </>
            ) : null}{" "}
            Hiking, MTB, Trail Run and Powder Project links are outbound planning
            searches. Their Data API is credential-gated; no API record is added
            without a valid source key. Detail pages also link to Wikipedia,
            Mountain Project and Recreation.gov where applicable, as outbound
            references rather than copied records.
          </p>
        </section>

        <section className="data-card" id="doability">
          <p className="eyebrow">Source checks</p>
          <h2>Every place carries a checked source page.</h2>
          <p>
            The source audit checks each record against an exact outbound page
            and the admission rules for its activity. Accepted pages include a
            government or land-manager page, an exact Recreation.gov listing,
            an exact Adventure Projects area or trail page, an exact specialist
            record, or an operator or destination site. Wikipedia, Wikidata,
            OpenStreetMap, search URLs and map shells are identity evidence.
          </p>
          <p>
            The catalogue has one published tier: every record shown has a
            positive, recorded doability verdict from an exact source page.
            Records with no positive evidence, a closure or private/no-entry
            status are withheld. The weekly report records dead, blocked,
            closed and private sources so those records can be repaired or
            quarantined.
          </p>
          <pre className="data-command">
            <code>npm run verify:doability</code>
          </pre>
          <p className="page-footnote">
            The weekly operator job runs the bounded candidate harvest and then
            the incremental doability check; it is safe to rerun because
            accepted URL checks and identity-link discovery are cached and
            reused within their freshness windows:
          </p>
          <pre className="data-command">
            <code>npm run curate:weekly</code>
          </pre>
          <p className="page-footnote">
            Per-record verdicts are written to data/poi-doability-verdicts.json;
            the committed evidence for shipped records is
            data/poi-doability-evidence.json; the machine report is
            data/poi-doability-report.json and the operator-readable report is
            data/poi-doability-report.md. The shipped gate manifest is
            public/data/verification.json. No
            Adventure Projects record is fetched or stored without a key; the
            exact API probe is recorded in data/adventure-projects-access.json.
          </p>
          <p className="page-footnote">
            Caves and peak activities use different admission rules. A cave is
            published when its public-access evidence is acceptable; a peak
            activity is published when a publisher list states a peak-bagging
            objective or a source states an ascent route. Cave records remain
            public-access evidence, not a current opening-hours check, and a
            peak activity record is not a promise that a route or access
            exists.
          </p>
        </section>

        <section className="data-card" id="adventure-projects">
          <p className="eyebrow">Adventure Projects</p>
          <h2>Five named sources, kept separate.</h2>
          <p>
            A live probe on {ADVENTURE_ACCESS.checkedAt.slice(0, 10)} called the
            documented Data API endpoint for each source.{" "}
            {ADVENTURE_ACCESS.sources.some((source) => source.keyPresent)
              ? `${ADVENTURE_ACCESS.sources.filter((source) => source.keyPresent).length} of ${ADVENTURE_ACCESS.sources.length} source keys were present; the table records what each endpoint actually returned.`
              : "No source key is present in this build, so the endpoints returned an access error instead of records."}{" "}
            These are the API-returned counts, not counts borrowed from another
            dataset.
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
            Some OpenBeta climbing records carry a Mountain Project area id.
            That id is an outbound link to the source area, not a record
            returned by the Mountain Project API. The same rule applies to the
            other four sources: a source link is not an ingested POI.
          </p>
          <pre className="data-command">
            <code>npm run probe:adventure-projects</code>
          </pre>
          <p className="page-footnote">
            Keys are read from MOUNTAIN_PROJECT_API_KEY, MTB_PROJECT_API_KEY,
            POWDER_PROJECT_API_KEY, HIKING_PROJECT_API_KEY and
            TRAIL_RUN_PROJECT_API_KEY. The collector refuses to publish when a
            key is absent and never substitutes another dataset. The official
            data pages say the API was deprecated in 2020 and that new key
            requests are declined, so a valid existing key or written access
            permission is required.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">The published lists</p>
          <h2>{LISTS.length} lists, distinct rule sets.</h2>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">List</th>
                <th scope="col">Published members</th>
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
                  <td data-label="Published members">
                    {list.objectives.length}
                  </td>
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
          <p className="eyebrow">Peak activity coverage</p>
          <h2>
            {PEAKS.length.toLocaleString("en-US")} published peak activities,{" "}
            {PEAK_AREAS.length} mountain ranges.
          </h2>
          <p>
            A published peak activity is a named summit plus a source-stated
            ascent route or a publisher-list peak-bagging objective.{" "}
            {PEAK_ACTIVITY_COUNTS.byActivity.hike.toLocaleString("en-US")} are
            hikes, {PEAK_ACTIVITY_COUNTS.byActivity.scramble.toLocaleString("en-US")}{" "}
            scrambles,{" "}
            {PEAK_ACTIVITY_COUNTS.byActivity.mountaineering.toLocaleString("en-US")}{" "}
            mountaineering routes and{" "}
            {PEAK_ACTIVITY_COUNTS.byActivity["peak-bagging"].toLocaleString("en-US")}{" "}
            are publisher-list peak-bagging objectives. Summits with no
            source-stated ascent activity are identity-only and stay out of the
            published layer. Every shipped peak activity carries a source page.
          </p>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col">Peak activities</th>
                <th scope="col">Share</th>
              </tr>
            </thead>
            <tbody>
              {coverageRows.map(([label, count]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td data-label="Peak activities">
                    {count.toLocaleString("en-US")}
                  </td>
                  <td data-label="Share">{peakShare(count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Ascent labels are the source&apos;s own easiest-route description,
            classified as hike, scramble or mountaineering. A blank or
            ambiguous description is never classified. Publisher-list
            peak-bagging objectives state the list membership, not a route
            character or grade.
          </p>
          <p>
            {areaPeaks.toLocaleString("en-US")} published peak activities share
            a range name with another peak activity and have a range page. Names
            are source values, not surveyed boundaries.
          </p>
          <div className="form-actions">
            <Link to="/areas" className="button">
              Browse the ranges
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
            Each peak page links its source. Sub-summits whose only published
            coordinate belongs to a parent article are left unmapped rather than
            stacked on one point.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing disciplines</p>
          <h2>Peak activities, climbing areas, caves and one rock list.</h2>
          <p>
            The catalogue holds peak activities, a location-only climbing index,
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
          <p className="eyebrow">Climbing places</p>
          <h2>
            {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing
            places on the map.
          </h2>
          <p>
            The count is the three layers the globe draws: the mapped crag
            points, the published via ferrata routes and the alpine objectives.
            Ferrata routes keep their own OpenStreetMap element, and alpine
            objectives link to an existing summit record when one matches.
          </p>
          <p>
            Crag records are generated from{" "}
            <a href={CLIMBING_SPOTS_META.sourceUrl} target="_blank" rel="noreferrer">
              {CLIMBING_SPOTS_META.source}
            </a>
            , published under {CLIMBING_SPOTS_META.license}. Every shipped
            record keeps its name, hierarchy, coordinates, source key and
            OpenBeta&apos;s discipline totals. The doability gate withholds
            source rows that lack a positive, recorded public-access source;
            those rows are listed in the prune report rather than published.
          </p>
          <p>
            The layer is location-only: no route, grade or description, and
            mountainproject.com is never crawled or copied. A header photograph
            comes from Wikimedia Commons only on a shipped record, with its
            author and licence; the rest use a clearly labelled climbing-area
            illustration rather than a nearby or parent-area image. Browsing
            starts at the published top-level areas; records with a source
            style show it, and the rest say it is not recorded rather than
            guessing. Verification is source and access evidence, not a booking,
            route or safety check.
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
            {CATALOGUE_COUNTS.cave.toLocaleString("en-US")} caves open to the
            public.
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
            , published under {CAVES_META.license}. Public access is checked
            against Wikidata&apos;s show-cave class and explicit visitor text,
            under CC0 1.0, checked {CAVES_META.accessCheckedAt}. The source
            extract is audited separately from the catalogue count.
          </p>
          <p>
            The doability gate re-checks every record against a public-access
            source and ships only {" "}
            {CATALOGUE_COUNTS.cave.toLocaleString("en-US")} cave systems.
            Audited systems are withheld when no source positively confirms that
            a visitor can enter them; the per-record reasons are in the prune
            report.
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

        <section className="data-card" aria-labelledby="reliability-title">
          <p className="eyebrow">Reliability</p>
          <h2 id="reliability-title">Unknown stays unknown.</h2>
          <p>
            A record is kept when a field is missing; the catalogue marks the gap
            instead of filling it. The shipped climbing layers contain{" "}
            {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} drawn places. A
            whole-degree point or a 0,0 placeholder keeps its page and
            hierarchy but is not used for a globe position or distance; only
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
            The {CATALOGUE_COUNTS.activity.toLocaleString("en-US")} shipped
            activity places are a verified base for discovery, not a complete
            world inventory of every trail, river or break. The global summit
            identity index is not a published peak layer: only{" "}
            {CATALOGUE_COUNTS.peak.toLocaleString("en-US")} peak activities
            carry a source-stated ascent or list objective. The build still has
            no complete route databases for bouldering, ice and mixed,
            scrambling or cave exploration, and no sourced camping or
            natural-landmark layers. Source candidates that failed the doability
            gate are recorded in the prune report, not shown here.
          </p>
          <div className="form-actions">
            <Link to="/places" className="button">
              Browse all places
            </Link>
            <Link to="/summits" className="button button--bright">
              Browse the peak activities
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
