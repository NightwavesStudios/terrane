import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { LISTS, PLACES } from "../data/catalogue";
import { CAVES_META } from "../data/cavesMeta";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { MOUNTAIN_PROJECT_STATS } from "../data/mountainProject";
import { DISCIPLINE_FAMILIES, disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel, type Freshness } from "../lib/freshness";

export default function DataPage() {
  const peakListCount = LISTS.filter((list) => list.subject === "peak").length;
  const routeListCount = LISTS.filter((list) => list.subject === "route").length;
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
            The Colorado 14ers list is inclusive: 58 named summits. 53 clear 300
            feet of prominence and the Colorado Mountain Club recognises 54 for
            completion. Terrane does not collapse that difference into a single
            “official” count. The Munros are the SMC's 282-peak list; DoBIH v18
            supplies heights,
            drops, coordinates and regions under CC BY 4.0. The Corbetts (222)
            and Donalds (89) use SMC membership with DoBIH v18.5 facts, and
            seven hills are shared between them. The Wainwrights are the 214
            fells in Wainwright's seven-volume Pictorial Guide, also supplied
            with DoBIH v18.5 facts. The 34 Furths add the SMC's 3,000 ft
            mountains outside Scotland, including Snowdon, and share four Lake
            District records with the Wainwrights. The 231 Grahams share 23
            lowland records with the Donalds. These four SMC lists and the
            Wainwrights use DoBIH v18.5 facts rather than separate heights or
            coordinates; the Munros remain on DoBIH v18 in this build. The
            Catskill list is the current 33 peaks
            after the 2021 revision, and its four winter repeats are a
            membership rule, not extra list entries.
          </p>
          <p>
            The Appalachian Mountain Club's New England 67, New England Hundred
            Highest and Northeast 115 overlap deliberately: one summit is one
            record with separate ranks per list. The Georgia 4,000 Challenge is
            the Georgia Appalachian Trail Club's 32-peak list. Both Seven
            Summits definitions are published — Bass uses Kosciuszko, Messner
            uses Puncak Jaya — rather than presenting one variant as the only
            truth. The Volcanic Seven adds the highest volcano on each
            continent. It reuses Kilimanjaro, Mount Elbrus and Ojos del Salado
            as the same catalogue records and adds four volcano records; it is
            a recognised challenge, not a single governing club roster.
          </p>
          <p>
            California's 14ers use the explicit 12-summit rule: at least 14,000
            feet and 300 feet of clean prominence. The 50 state highpoints
            follow the Highpointers Club and USGS/Wikipedia table; non-summit
            high points such as Ebright Azimuth remain list members. The UIAA
            Alpine 4000ers are the official 82-summit catalogue, not a
            prominence-filtered prize. The 14 eight-thousanders are the UIAA
            list above 8,000 metres; Everest and K2 reuse their existing
            records. Both Seven Second Summits definitions are published as
            well — Bass uses Mount Townsend, Messner uses Sumantri — because
            the Australian-continent definition changes the seventh peak.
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
            Each peak page links its source. List membership and rules belong to
            the publisher; Terrane is not an official finisher record. For the
            UIAA sub-summits whose parent article is the only published
            coordinate, the coordinate is used once for the parent record and
            the other sub-summits are deliberately left unmapped rather than
            placed on the same point.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Climbing disciplines</p>
          <h2>Summits, spots and one sourced rock list.</h2>
          <p>
            The catalogue holds summit objectives, a location-only climbing spot
            index and one editorial rock route list. A discipline describes an
            objective; it is not a separate catalogue or tab. These are the
            families Terrane publishes into:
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
            A type tab or discipline filter appears in the catalogue only when a
            sourced objective carries it, so no empty Ice or Cave section is
            published. The private log already records a style for every climb
            and accepts custom climbs such as boulder problems, crag routes and
            cave trips. Those entries stay personal: they are not catalogue
            facts and do not change peak-list progress.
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
            key and OpenBeta&apos;s discipline totals.{" "}
            {CLIMBING_SPOTS_META.mountainProjectLinked.toLocaleString("en-US")}{" "}
            records carry a Mountain Project area id and link straight to that
            area; the rest link to a Mountain Project search for the name. The
            catalogue covers {CLIMBING_SPOTS_META.countries} countries and is
            refreshed by a daily GitHub workflow.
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
            Mountain Project&apos;s terms prohibit crawling its site. Terrane
            does not fetch or scrape mountainproject.com; the area id comes from
            OpenBeta&apos;s open dataset. The layer is location-only: no route,
            grade, description or photo is imported, and no route coverage is
            claimed.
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
            entrances in{" "}
            {CAVES_META.publishedSystems.toLocaleString("en-US")} records across{" "}
            {CAVES_META.publishedCountries} countries:{" "}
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
            checked {MOUNTAIN_PROJECT_STATS.checkedAt}. This catalogue is not a
            complete copy of that tree: it holds{" "}
            {CLIMBING_SPOTS_META.count.toLocaleString("en-US")} locations, and{" "}
            {CLIMBING_SPOTS_META.mountainProjectLinked.toLocaleString("en-US")}{" "}
            carry a Mountain Project area id. OpenBeta&apos;s public statistics
            report 42,602 crags; the rest of Mountain Project&apos;s tree is not
            in the open dataset.
          </p>
          <p>
            No claim of completeness is made. Mountain Project&apos;s terms
            prohibit crawling its site, so Terrane does not fill the gap by
            scraping; a spot enters only when an open source publishes it. The
            daily sync can add new OpenBeta records but cannot invent the missing
            ids.
          </p>
        </section>

        <section className="data-card">
          <p className="eyebrow">Freshness</p>
          <h2>{freshness.current} current place sources.</h2>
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
            This build contains {peakListCount} complete peak lists, from the NH
            48 and the 282 Munros to the New England 67, New England Hundred
            Highest, Northeast 115, Georgia 4,000, California 14ers, the 50
            state highpoints, the UIAA Alpine 4000ers, the 14
            eight-thousanders, both Seven Summits and both Seven Second
            Summits definitions, the 222 Corbetts, the 89 Donalds, the 214
            Wainwrights, the 34 Furths and the 231 Grahams. It also contains{" "}
            {routeListCount} editorial route list: Tensleep Canyon: Editor&apos;s
            Selection, twelve routes drawn from the USFS Bighorn climbing
            inventory. A route list is a curated selection, not a complete area
            inventory. The combined catalogue also adds{" "}
            {CLIMBING_SPOTS_META.count.toLocaleString("en-US")} climbing spots
            from OpenBeta,{" "}
            {CLIMBING_SPOTS_META.mountainProjectLinked.toLocaleString("en-US")}{" "}
            of them with a direct Mountain Project area link, and{" "}
            {CAVES_META.publishedSystems.toLocaleString("en-US")} audited cave
            records holding{" "}
            {CAVES_META.publishedCount.toLocaleString("en-US")} published
            entrances from OpenStreetMap. The build still does not contain a global peak
            catalogue or complete route databases for bouldering, ice and
            mixed, scrambling or cave trips; the cave layer is a mapped-cave
            index, not a route or access inventory. Those enter when a
            sourced list exists. Other regions and venues need the same
            curation, licensing and provenance before they are published.
          </p>
          <p>
            Signed-in records are stored in Terrane's D1 account database and
            reached through a secure, HTTP-only passkey session. Accounts use a
            passkey on your device and a one-time recovery key, never a
            password. Browse signed out without creating an account. A record
            made in this browser before accounts existed can be imported from
            Settings; exports always remain available and never include the
            publisher's licensed artwork.
          </p>
          <p>
            Account data is separate from the sourced catalogue and is never
            mixed into the open peak layer. The peak index remains bundled and
            auditable while the atlas is gated. Private collections and their
            objectives are personal record data; they never change publisher-list
            progress or become sourced facts.
          </p>
          <div className="form-actions">
            <Link to="/progress" className="button">
              Your record
            </Link>
            <Link to="/lists" className="button button--bright">
              Open the lists
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
