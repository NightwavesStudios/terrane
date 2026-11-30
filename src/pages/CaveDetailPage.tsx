import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { CAVES_META } from "../data/cavesMeta";
import { loadCave, wikipediaSearchUrl, type Cave } from "../lib/caves";
import { formatElevation } from "../lib/format";
import { freshnessFor, freshnessLabel } from "../lib/freshness";
import { useRecord } from "../state/RecordContext";

function CaveRecord({ cave }: { cave: Cave }) {
  const { units } = useRecord();
  const coordinates = `${cave.lat.toFixed(5)}, ${cave.lon.toFixed(5)}`;
  const osmHref = cave.osmUrl ?? cave.osmSearchUrl;
  const wikipediaHref =
    cave.wikipediaUrl ?? wikipediaSearchUrl(cave.name) ?? undefined;
  const mapHref = `https://www.openstreetmap.org/#map=15/${cave.lat}/${cave.lon}`;

  return (
    <div className="content-page content-page--detail">
      <Link to="/caves" className="back-link">
        <Icon name="arrow" size={15} /> Back to cave entrances
      </Link>

      <PageHeader
        eyebrow="Caves / Entrance"
        title={<>{cave.name || "Unnamed cave entrance"}.</>}
        description={`${cave.country}. A cave entrance mapped in OpenStreetMap.`}
        aside={
          <div className="status-card">
            <span className="status-card__label">Source</span>
            <strong>OpenStreetMap</strong>
            <span>
              {cave.osmUrl
                ? "The extract carries an exact OSM element link."
                : "The extract carries no OSM element id; the link opens a name search."}
            </span>
          </div>
        }
      />

      <section className="data-card" aria-labelledby="cave-facts-title">
        <p className="eyebrow">Entrance</p>
        <h2 id="cave-facts-title">Where it is.</h2>
        <dl className="peak-facts">
          <div>
            <dt>Country</dt>
            <dd>{cave.country}</dd>
          </div>
          <div>
            <dt>Coordinates</dt>
            <dd className="peak-facts__coordinates">{coordinates}</dd>
          </div>
          <div>
            <dt>Elevation</dt>
            <dd>
              {cave.elevationM === null
                ? "Not recorded"
                : formatElevation(cave.elevationM, units)}
            </dd>
          </div>
          <div>
            <dt>OSM element</dt>
            <dd>
              {cave.osmType && cave.osmId
                ? `${cave.osmType} ${cave.osmId}`
                : "Not published in this extract"}
            </dd>
          </div>
          {cave.altNames.length ? (
            <div>
              <dt>Also known as</dt>
              <dd>{cave.altNames.join(" · ")}</dd>
            </div>
          ) : null}
        </dl>
        <div className="form-actions">
          <a
            href={osmHref}
            target="_blank"
            rel="noreferrer"
            className="button button--bright"
          >
            {cave.osmUrl ? "Open on OpenStreetMap" : "Search OpenStreetMap"}{" "}
            <span aria-hidden="true">↗</span>
          </a>
          <a href={mapHref} target="_blank" rel="noreferrer" className="button">
            Open the map
          </a>
          <Link to="/caves" className="button">
            All cave entrances
          </Link>
        </div>
        {!cave.osmUrl ? (
          <p className="page-footnote">
            This entrance comes from the same OpenStreetMap-derived extract, but
            its OSM element id was not published in the snapshot. The search
            link asks OpenStreetMap for the recorded name; it does not guess an
            element.
          </p>
        ) : null}
      </section>

      <section className="data-card" aria-labelledby="cave-detail-title">
        <p className="eyebrow">More detail</p>
        <h2 id="cave-detail-title">Follow the record.</h2>
        {cave.description ? (
          <p className="detail-copy">{cave.description}</p>
        ) : (
          <p className="detail-copy">
            The open snapshot records the entrance and its location. It does not
            carry a cave survey, route description, photo or interior detail.
          </p>
        )}
        <div className="form-actions">
          {cave.wikipediaUrl ? (
            <a
              href={cave.wikipediaUrl}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Wikipedia article <span aria-hidden="true">↗</span>
            </a>
          ) : wikipediaHref ? (
            <a
              href={wikipediaHref}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Search Wikipedia <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          {cave.wikidataUrl ? (
            <a
              href={cave.wikidataUrl}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Wikidata <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          {cave.website ? (
            <a
              href={cave.website}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Operator or official site <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </div>
        <p className="page-footnote">
          Outbound links are supplied by the open record. Terrane does not copy
          the destination&apos;s content.
        </p>
      </section>

      <section className="data-card" aria-labelledby="cave-access-title">
        <p className="eyebrow">Access and safety</p>
        <h2 id="cave-access-title">An entrance is not a welcome mat.</h2>
        <p className="detail-copy">
          Caving is dangerous and access is often regulated. This page records
          that an entrance is mapped; it does not mean the cave is open, safe or
          legally accessible. Check the land manager, seasonal closures and bat
          protections, and go with trained cavers and the right equipment.
        </p>
        <p className="detail-copy">
          The snapshot does not publish opening hours, access status or a
          difficulty grade. Those fields remain unknown rather than invented.
        </p>
      </section>

      <section className="data-card" aria-labelledby="cave-source-title">
        <p className="eyebrow">Source</p>
        <h2 id="cave-source-title">Where this comes from.</h2>
        <table className="source-table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Kind</th>
              <th scope="col">Licence / checked</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                <a
                  href={CAVES_META.licenseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenStreetMap contributors
                </a>
              </th>
              <td data-label="Kind">Community map</td>
              <td data-label="Licence">
                {CAVES_META.license}
                <br />
                <small>
                  Checked {CAVES_META.generatedAt} ·{" "}
                  {freshnessLabel(freshnessFor(CAVES_META.generatedAt))}
                </small>
              </td>
            </tr>
            <tr>
              <th scope="row">
                <a
                  href={CAVES_META.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Cave World Map monthly extract
                </a>
              </th>
              <td data-label="Kind">OSM snapshot</td>
              <td data-label="Licence">
                {CAVES_META.license}
                <br />
                <small>
                  {CAVES_META.count.toLocaleString("en-US")} entrances ·{" "}
                  {CAVES_META.countries} countries
                </small>
              </td>
            </tr>
          </tbody>
        </table>
        <p className="page-footnote">
          Terrane stores the entrance name, country, coordinates, OSM element id
          and outbound links only. It does not copy the cave interior, a survey,
          a route or a photo. OpenStreetMap is community-mapped: an unmapped cave
          is not evidence that none exists.
        </p>
      </section>
    </div>
  );
}

export default function CaveDetailPage() {
  const { slug = "" } = useParams();
  const [cave, setCave] = useState<Cave | null>(null);
  const [lookup, setLookup] = useState<"loading" | "ready" | "missing">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    setCave(null);
    setLookup("loading");
    loadCave(slug)
      .then((found) => {
        if (cancelled) return;
        setCave(found ?? null);
        setLookup(found ? "ready" : "missing");
      })
      .catch(() => {
        if (!cancelled) setLookup("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (cave) return <CaveRecord cave={cave} />;

  if (lookup === "loading") {
    return (
      <div className="content-page" aria-busy="true">
        <PageHeader
          eyebrow="Caves / Loading"
          title={
            <>
              Reading the cave <span className="display-italic">entrance.</span>
            </>
          }
          description={`Looking up “${slug}”.`}
        />
      </div>
    );
  }

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Caves / Not found"
        title={
          <>
            No cave <span className="display-italic">entrance.</span>
          </>
        }
        description={`“${slug}” is not one of the ${CAVES_META.count.toLocaleString("en-US")} mapped cave entrances.`}
      />
      <Link to="/caves" className="text-link">
        Back to cave entrances <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
