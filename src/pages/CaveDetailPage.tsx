import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import DoabilityBadge from "../components/DoabilityBadge";
import Icon from "../components/Icon";
import LocationMap from "../components/LocationMap";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import SaveButton from "../components/SaveButton";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import { CAVES_META } from "../data/cavesMeta";
import {
  loadCaveSystem,
  type Cave,
  type CaveSystemPage,
} from "../lib/caves";
import {
  recreationSearchUrl,
  wikipediaSearchUrl,
} from "../lib/externalLinks";
import { isDoabilityVerified } from "../lib/doabilityStatus";
import { formatElevation } from "../lib/format";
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
  const entrances = system.entrances;
  const entranceWord = entrances.length === 1 ? "entrance" : "entrances";
  const coordinates = `${system.lat.toFixed(5)}, ${system.lon.toFixed(5)}`;
  const wikipediaHref = firstValue(entrances, (cave) => cave.wikipediaUrl);
  const wikidataHref =
    firstValue(entrances, (cave) => cave.wikidataUrl) ??
    (system.accessQid
      ? `https://www.wikidata.org/wiki/${system.accessQid}`
      : null);
  const website = firstValue(entrances, (cave) => cave.website);
  const wikipediaSearch = wikipediaSearchUrl(system.name);
  const recreation = recreationSearchUrl(system.name, system.country);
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
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${system.lat},${system.lon}`;

  const elevations = entrances
    .map((cave) => cave.elevationM)
    .filter((value): value is number => value !== null);
  const elevation = (() => {
    if (!elevations.length) return "Not recorded";
    const lowest = Math.min(...elevations);
    const highest = Math.max(...elevations);
    return lowest === highest
      ? formatElevation(lowest, units)
      : `${formatElevation(lowest, units)} – ${formatElevation(highest, units)}`;
  })();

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
        title={system.name}
        actions={
          <div className="page-header__badge-row">
            <DoabilityBadge
              verified={isDoabilityVerified("cave", system.key)}
            />
            <SaveButton
              target={{ kind: "cave", slug: system.slug, name: system.name }}
            />
          </div>
        }
      />

      {photo ? (
        <SourcePhotoFigure photo={photo} variant="banner" />
      ) : (
        <LocationMap
          lat={system.lat}
          lon={system.lon}
          label={system.name}
          caption={`Mapped cave entrance · ${system.country}`}
        />
      )}

      <NearYou lat={system.lat} lon={system.lon} />

      <section className="data-card" aria-labelledby="cave-facts-title">
        <p className="eyebrow">Cave record</p>
        <h2 id="cave-facts-title">Where it is</h2>
        <dl className="peak-facts">
          <div>
            <dt>Activity</dt>
            <dd>Caving</dd>
          </div>
          <div>
            <dt>Country</dt>
            <dd>{system.country}</dd>
          </div>
          <div>
            <dt>Region</dt>
            <dd>Not recorded</dd>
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
          {altNames.length ? (
            <div>
              <dt>Also known as</dt>
              <dd>{altNames.join(" · ")}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="data-card" aria-labelledby="cave-detail-title">
        <p className="eyebrow">The cave</p>
        <div className="poi-section-head">
          <h2 id="cave-detail-title">About this cave</h2>
          <span className="poi-badge poi-badge--quiet">Source note</span>
        </div>
        <p className="detail-copy">
          {description ??
            `A cave system in ${system.country} with ${entrances.length} mapped ${entranceWord}. The source records its access as “${system.accessLabel}”. No editor has written a local description for this cave yet.`}
        </p>
        <p className="poi-about__pending">
          This is a source-derived note, not human editorial. Visitor tags and
          access can change; confirm with the operator or land manager.
        </p>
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
              Wikipedia article <span aria-hidden="true">↗</span>
            </a>
          ) : wikipediaSearch ? (
            <a
              href={wikipediaSearch}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Search Wikipedia <span aria-hidden="true">↗</span>
            </a>
          ) : null}
          {recreation ? (
            <a
              href={recreation}
              target="_blank"
              rel="noreferrer"
              className="button"
            >
              Search Recreation.gov <span aria-hidden="true">↗</span>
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
          <a
            href={directionsHref}
            target="_blank"
            rel="noreferrer"
            className="button"
          >
            Get directions <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p className="page-footnote">
          Visitor tags may be outdated. An entrance on the map is not permission
          to enter; check the operator and land manager, and go with trained
          cavers.
        </p>
      </section>

      <section className="data-card" aria-labelledby="cave-entrances-title">
        <p className="eyebrow">Entrances</p>
        <h2 id="cave-entrances-title">Mapped {entranceWord}</h2>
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
                <small>{cave.website ? "Official website" : "No direct link"}</small>
              </span>
              {cave.website ? (
                <a
                  href={cave.website}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open the website for ${cave.name || "this entrance"}`}
                >
                  <Icon name="arrow" size={18} />
                </a>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <footer className="poi-source cave-source-footer">
        <div>
          <p className="eyebrow">Sources</p>
          <p>
            <a href={CAVES_META.sourceUrl} target="_blank" rel="noreferrer">
              OpenStreetMap via Cave World Map
            </a>{" "}
            · {CAVES_META.license}
            {system.accessQid ? (
              <>
                {" · "}
                <a
                  href={`https://www.wikidata.org/wiki/${system.accessQid}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Wikidata {system.accessQid}
                </a>
              </>
            ) : null}
          </p>
        </div>
        <div>
          <p className="eyebrow">Checked</p>
          <p>{CAVES_META.generatedAt} · public-access evidence: {system.accessLabel}</p>
          <p className="poi-source__note">
            An entrance on the map is not permission to enter. Access is
            evidence from the source, not a current opening check or a booking.
          </p>
        </div>
      </footer>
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
        description={`“${slug}” is not one of the ${CAVES_META.publishedSystems.toLocaleString("en-US")} source-admitted cave systems.`}
      />
      <Link to="/caves" className="text-link">
        Back to caves <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
