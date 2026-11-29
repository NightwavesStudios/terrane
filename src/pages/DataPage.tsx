import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { LISTS } from "../data/lists";
import {
  WHITE_MOUNTAINS_PLACES,
  WHITE_MOUNTAINS_REGION,
} from "../data/whiteMountains";

export default function DataPage() {
  return (
    <div className="content-page">
      <PageHeader
        eyebrow="About / Data"
        title={
          <>
            Data &amp; <span className="display-italic">sources.</span>
          </>
        }
        description="Where every list, height and coordinate came from."
      />

      <div className="data-layout">
        <section className="data-card">
          <p className="eyebrow">The complete lists</p>
          <h2>{LISTS.length} lists, distinct rule sets.</h2>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">List</th>
                <th scope="col">Peaks</th>
                <th scope="col">Publisher / edition</th>
                <th scope="col">Rule note</th>
              </tr>
            </thead>
            <tbody>
              {LISTS.map((list) => (
                <tr key={list.id}>
                  <th scope="row">
                    <Link to={`/lists/${list.slug}`}>{list.title}</Link>
                  </th>
                  <td data-label="Peaks">{list.peaks.length}</td>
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
          <p className="eyebrow">The White Mountains pilot</p>
          <h2>{WHITE_MOUNTAINS_PLACES.length} places that are not peaks.</h2>
          <p>
            The discovery pilot adds the huts, waterfalls, lakes, passes,
            ravines, scenic roads and historic sites around the White
            Mountains. It is a curated regional set, not a global POI dump:
            every place carries a point, a source and a short access note, and
            no summit from the lists is repeated. Places are separate from the
            peak catalogue and do not affect list progress or your record.
          </p>
          <table className="source-table">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Mountain huts</th>
                <td data-label="Source">
                  <a
                    href="https://www.outdoors.org/lodging-camping/huts/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Appalachian Mountain Club
                  </a>
                </td>
              </tr>
              <tr>
                <th scope="row">Parks and forest</th>
                <td data-label="Source">
                  <a
                    href="https://www.nhstateparks.org/find-parks-trails"
                    target="_blank"
                    rel="noreferrer"
                  >
                    NH State Parks
                  </a>{" "}
                  and{" "}
                  <a
                    href="https://www.fs.usda.gov/whitemountain"
                    target="_blank"
                    rel="noreferrer"
                  >
                    US Forest Service
                  </a>
                </td>
              </tr>
              <tr>
                <th scope="row">
                  Waterfalls, lakes, ranges, passes, ravines, roads and heritage
                </th>
                <td data-label="Source">
                  Wikipedia articles linked from each place page
                </td>
              </tr>
              <tr>
                <th scope="row">Coordinates</th>
                <td data-label="Source">
                  Wikidata (CC0), checked against the linked source on{" "}
                  {WHITE_MOUNTAINS_REGION.checked}
                </td>
              </tr>
              <tr>
                <th scope="row">Summaries and access notes</th>
                <td data-label="Source">
                  Terrane editorial copy, not copied from the source
                </td>
              </tr>
            </tbody>
          </table>
          <p>
            The raw Terrane POI cells were audited first. They are real
            OpenStreetMap, US Forest Service and RIDB records, but they are
            facility-scale (campgrounds, parking, toilets, shelters), they
            repeat the same place across sources, and they do not carry the
            destination categories or editorial access notes a discovery
            surface needs. The pilot therefore uses curated records with one
            named source each. Raw POIs are not rendered on the globe.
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
          <p className="eyebrow">Current boundary</p>
          <h2>What is not here yet.</h2>
          <p>
            This build contains {LISTS.length} complete lists, from the NH 48
            and the 282 Munros to the New England 67, New England Hundred
            Highest, Northeast 115, Georgia 4,000, California 14ers, the 50
            state highpoints, the UIAA Alpine 4000ers, the 14
            eight-thousanders, both Seven Summits and both Seven Second
            Summits definitions, the 222 Corbetts, the 89 Donalds, the 214
            Wainwrights, the 34 Furths             and the 231 Grahams, plus the first sourced discovery region, the
            White Mountains. It does not contain a global peak catalogue or a
            global place catalogue. Other regions need the same curation,
            licensing and provenance before they are published.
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
            auditable while the atlas is gated.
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
