import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import PlanBlock from "../components/PlanBlock";
import SaveButton from "../components/SaveButton";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import { CAVES_META } from "../data/cavesMeta";
import {
  loadCaveSystem,
  wikipediaSearchUrl,
  type Cave,
  type CaveSystemPage,
} from "../lib/caves";
import { formatElevation } from "../lib/format";
import { freshnessFor, freshnessLabel } from "../lib/freshness";
import { loadCavePhoto } from "../lib/placePhoto";
import { useRecord } from "../state/RecordContext";
import type { SourcePhoto } from "../types/photos";

function firstValue<T>(
  caves: Cave[],
  pick: (cave: Cave) => T | null,
): T | null {
  for (const cave of caves) {
    const value = pick(cave);
    if (value !== null && value !== undefined) return value;
  }
  return null;
}

function CaveRecord({ page }: { page: CaveSystemPage }) {
  const { system } = page;
  const { units } = useRecord();
  const primary = system.primary;
  const entrances = system.entrances;
  const entranceWord = entrances.length === 1 ? "entrance" : "entrances";
  const coordinates = `${system.lat.toFixed(5)}, ${system.lon.toFixed(5)}`;
  const osmHref = primary.osmUrl ?? primary.osmSearchUrl;
  const mapHref = `https://www.openstreetmap.org/#map=15/${system.lat}/${system.lon}`;
  const wikipediaHref =
    firstValue(entrances, (cave) => cave.wikipediaUrl) ??
    wikipediaSearchUrl(system.name);
  const wikidataHref =
    firstValue(entrances, (cave) => cave.wikidataUrl) ??
    (system.accessQid
      ? `https://www.wikidata.org/wiki/${system.accessQid}`
      : null);
  const website = firstValue(entrances, (cave) => cave.website);
  const operator = firstValue(entrances, (cave) => cave.operator);
  const openingHours = firstValue(entrances, (cave) => cave.openingHours);
  const phone = firstValue(entrances, (cave) => cave.phone);
  const address = firstValue(entrances, (cave) => cave.address);
  const wheelchair = firstValue(entrances, (cave) => cave.wheelchair);
  const capacity = firstValue(entrances, (cave) => cave.capacity);
  const description = firstValue(entrances, (cave) => cave.description);
  const altNames = [
    ...new Set(entrances.flatMap((cave) => cave.altNames)),
  ];

  const [photo, setPhoto] = useState<SourcePhoto | null>(null);
  useEffect(() => {
    let cancelled = false;
    setPhoto(null);
    loadCavePhoto(system.key).then((next) => {
      if (!cancelled) setPhoto(next);
    });
    return () => {
      cancelled = true;
    };
  }, [system.key]);

  const elevations = entrances
    .map((cave) => cave.elevationM)
    .filter((value): value is number => value !== null);
  const elevation =
    elevations.length === 0
      ? "Not recorded"
      : Math.min(...elevations) === Math.max(...elevations)
        ? formatElevation(Math.min(...elevations), units)
        : `${formatElevation(Math.min(...elevations), units)} – ${formatElevation(
            Math.max(...elevations),
            units,
          )}`;

  const visitorFields: [string, string][] = [];
  if (operator) visitorFields.push(["Operator", operator]);
  if (openingHours) visitorFields.push(["Opening hours", openingHours]);
  if (phone) visitorFields.push(["Phone", phone]);
  if (address) visitorFields.push(["Address", address]);
  if (wheelchair) {
    visitorFields.push([
      "Wheelchair",
      wheelchair[0].toUpperCase() + wheelchair.slice(1),
    ]);
  }
  if (capacity !== null) visitorFields.push(["Capacity", String(capacity)]);

  const accessReason =
    system.accessClass === "open"
      ? system.accessReason
          .replace(/^Open to the public:\s*/i, "")
          .replace(/^./, (c) => c.toUpperCase())
      : system.accessReason;

  return (
    <div className="content-page content-page--detail">
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/caves">Caves</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">›</span>
          <span aria-current="page">{system.name}</span>
        </span>
      </nav>

      <PageHeader
        eyebrow={entrances.length > 1 ? "Caves / Cave system" : "Caves"}
        title={<>{system.name}.</>}
        actions={
          <SaveButton
            target={{ kind: "cave", slug: system.slug, name: system.name }}
          />
        }
      />

      <p className="page-footnote cave-audit-note">
        <strong>{system.accessLabel}.</strong> {accessReason} Identity:{" "}
        {system.auditLabel.toLowerCase()}. A deterministic source-evidence
        classification, not a booking or a field check.
      </p>

      {photo ? <SourcePhotoFigure photo={photo} variant="banner" /> : null}

      <NearYou lat={system.lat} lon={system.lon} />

      <section className="data-card" aria-labelledby="cave-facts-title">
        <p className="eyebrow">Cave record</p>
        <h2 id="cave-facts-title">Where it is.</h2>
        <dl className="peak-facts">
          <div>
            <dt>Country</dt>
            <dd>{system.country}</dd>
          </div>
          <div>
            <dt>Coordinates</dt>
            <dd className="peak-facts__coordinates">{coordinates}</dd>
          </div>
          <div>
            <dt>Access</dt>
            <dd>{system.accessLabel}</dd>
          </div>
          <div>
            <dt>Elevation</dt>
            <dd>{elevation}</dd>
          </div>
          <div>
            <dt>Entrances</dt>
            <dd>
              {entrances.length} mapped {entranceWord}
            </dd>
          </div>
          <div>
            <dt>Primary OSM element</dt>
            <dd>
              {primary.osmType && primary.osmId
                ? `${primary.osmType} ${primary.osmId}`
                : "Not published in this extract"}
            </dd>
          </div>
          {altNames.length ? (
            <div>
              <dt>Also known as</dt>
              <dd>{altNames.join(" · ")}</dd>
            </div>
          ) : null}
        </dl>
        <PlanBlock
          title="Check the entrance."
          links={[
            {
              label: primary.osmUrl
                ? "Open on OpenStreetMap"
                : "Search OpenStreetMap",
              href: osmHref,
              note: primary.osmUrl
                ? "The exact source element"
                : "Name search; the snapshot published no element id",
            },
            {
              label: "Open the area on OpenStreetMap",
              href: mapHref,
              note: "The mapped entrance location",
            },
          ]}
          note="An entrance on the map is not permission to enter. The access label records source evidence, not a current opening check; check the land manager and go with trained cavers."
        />
        {!primary.osmUrl ? (
          <p className="page-footnote">
            This record has no OSM element id in the snapshot: it comes from the
            extract&apos;s core set or from a Wikidata show-cave item. The search
            link asks OpenStreetMap for the recorded name; it does not guess an
            element.
          </p>
        ) : null}
      </section>

      <section className="data-card" aria-labelledby="cave-detail-title">
        <p className="eyebrow">Direct data</p>
        <h2 id="cave-detail-title">What the record says.</h2>
        {description ? (
          <p className="detail-copy">{description}</p>
        ) : (
          <p className="detail-copy">
            The open record carries no description for this cave.
          </p>
        )}
        {visitorFields.length ? (
          <dl className="peak-facts">
            {visitorFields.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="page-footnote">
            No website, operator, opening hours, phone, address or wheelchair
            tag is recorded.
          </p>
        )}
        <div className="form-actions">
          {website ? (
            <a
              href={website}
              target="_blank"
              rel="noreferrer"
              className="button button--bright"
            >
              Official website <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          {phone ? (
            <a
              href={`tel:${phone.replace(/[^\d+]/g, "")}`}
              className="button"
            >
              Call {phone}
            </a>
          ) : null}
          {wikipediaHref ? (
            <a
              href={wikipediaHref}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              {firstValue(entrances, (cave) => cave.wikipediaUrl)
                ? "Wikipedia article"
                : "Search Wikipedia"}{" "}
              <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          {wikidataHref ? (
            <a
              href={wikidataHref}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Wikidata <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </div>
        <p className="page-footnote">
          Visitor tags may be outdated; check with the operator before relying
          on them.
        </p>
      </section>

      <section className="data-card" aria-labelledby="cave-entrances-title">
        <p className="eyebrow">Entrances</p>
        <h2 id="cave-entrances-title">Mapped {entranceWord}.</h2>
        <p>
          {entrances.length > 1
            ? "These entrances share a Wikipedia/Wikidata item, or a name within 2 km. The grouping is derived from the open map; it does not prove the passages connect."
            : "An unmapped entrance is not evidence that none exists."}
        </p>
        <div className="spot-children">
          {entrances.map((cave, index) => (
            <div className="spot-child" key={cave.key}>
              <div>
                <p className="eyebrow">
                  Entrance {index + 1}
                  {cave.osmType ? ` · ${cave.osmType}` : ""}
                </p>
                <h2>{cave.name || "Unnamed entrance"}</h2>
                <p>
                  {cave.lat.toFixed(5)}, {cave.lon.toFixed(5)}
                  {cave.elevationM !== null
                    ? ` · ${formatElevation(cave.elevationM, units)}`
                    : ""}
                </p>
              </div>
              <span className="spot-child__meta">
                {cave.altNames.length
                  ? cave.altNames.join(" · ")
                  : cave.country}
                <br />
                <small>
                  {cave.osmUrl ? "Exact OSM element" : "OSM name search"}
                </small>
              </span>
              <a
                href={cave.osmUrl ?? cave.osmSearchUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${cave.name || "entrance"} on OpenStreetMap`}
              >
                <Icon name="arrow" size={18} />
              </a>
            </div>
          ))}
        </div>
      </section>

      <section className="data-card" aria-labelledby="cave-access-title">
        <p className="eyebrow">Access and safety</p>
        <h2 id="cave-access-title">Evidence, not a welcome mat.</h2>
        <p className="detail-copy">
          Terrane publishes this cave because a source describes public access:
          a Wikidata show-cave item, or explicit visitor text in the
          OpenStreetMap record. That is evidence, not a current opening check, a
          booking or permission to enter.
        </p>
        <p className="detail-copy">
          Caves close for bats, weather, maintenance and land-management
          reasons. Check the operator&apos;s current opening times and the land
          manager before travelling, and go with trained cavers and the right
          equipment. The snapshot does not publish a difficulty grade or a full
          survey; those fields remain unknown rather than invented.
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
                  {CAVES_META.publishedCount.toLocaleString("en-US")} published
                  entrances · {CAVES_META.publishedCountries} countries
                </small>
              </td>
            </tr>
            {system.accessQid ? (
              <tr>
                <th scope="row">
                  <a
                    href={`https://www.wikidata.org/wiki/${system.accessQid}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Wikidata show cave {system.accessQid}
                  </a>
                </th>
                <td data-label="Kind">Open-data item</td>
                <td data-label="Licence">
                  CC0 1.0
                  <br />
                  <small>Checked {CAVES_META.accessCheckedAt}</small>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <p className="page-footnote">
          Terrane stores the entrance name, country, coordinates, OSM element
          id, visitor tags and outbound links only. It does not copy the cave
          interior, a survey or a route. Public access comes from Wikidata&apos;s
          show-cave class or explicit source text, not from opening hours or a
          nearby entrance. Where the record names a Wikidata item or Wikipedia
          article with a Commons photograph, the page shows it with the author
          and licence. Suppressed source records remain available internally for
          review.
        </p>
      </section>
    </div>
  );
}

export default function CaveDetailPage() {
  const { slug = "" } = useParams();
  const [page, setPage] = useState<CaveSystemPage | null>(null);
  const [lookup, setLookup] = useState<"loading" | "ready" | "missing">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    setPage(null);
    setLookup("loading");
    loadCaveSystem(slug)
      .then((found) => {
        if (cancelled) return;
        setPage(found ?? null);
        setLookup(found ? "ready" : "missing");
      })
      .catch(() => {
        if (!cancelled) setLookup("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (page) {
    if (page.requested.key !== page.system.key) {
      return <Navigate to={`/caves/${page.system.slug}`} replace />;
    }
    return <CaveRecord page={page} />;
  }

  if (lookup === "loading") {
    return (
      <div className="content-page" aria-busy="true">
        <PageHeader
          eyebrow="Caves / Loading"
          title={
            <>
              Reading the <span className="display-italic">cave.</span>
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
            No cave <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not one of the ${CAVES_META.publishedSystems.toLocaleString("en-US")} public-access cave records.`}
      />
      <Link to="/caves" className="text-link">
        Back to caves <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
