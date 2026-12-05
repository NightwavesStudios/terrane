import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import LocationMap from "../components/LocationMap";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import PlanBlock from "../components/PlanBlock";
import SaveButton from "../components/SaveButton";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import { climbStyleLabel, tripStyle } from "../data/climbStyles";
import {
  getListForPeak,
  getPeak,
  PEAKS,
  peakRankInList,
} from "../data/catalogue";
import type { CatalogueList } from "../types/catalogue";
import { ascentStyleLabel } from "../lib/ascent";
import { formatElevation } from "../lib/format";
import { areaForPeak } from "../lib/peakAreas";
import { loadPlacePhoto } from "../lib/placePhoto";
import { formatTripDate, getPeakTrips } from "../lib/progress";
import { PEAK_NAMES, useRecord } from "../state/RecordContext";
import type { SourcePhoto } from "../types/photos";

function splitLocation(location: string | undefined): {
  country: string;
  region: string;
} {
  if (!location) return { country: "Not recorded", region: "Not recorded" };
  if (/\s\/\s/.test(location)) {
    return { country: location, region: "Not recorded" };
  }
  const parts = location
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 1) {
    return { country: parts[0], region: "Not recorded" };
  }
  return {
    country: parts[parts.length - 1],
    region: parts.slice(0, -1).join(", "),
  };
}

function summitAbout(
  peak: {
    name: string;
    elevationM: number;
    elevationFt?: number;
    range?: string;
  },
  country: string,
  region: string,
  listCount: number,
  units: "metric" | "imperial",
): string {
  const elevation = formatElevation(
    peak.elevationM,
    units,
    peak.elevationFt,
  );
  const countryLabel =
    country === "United States" ? "the United States" : country;
  const where = [region !== "Not recorded" ? region : null, countryLabel]
    .filter((value): value is string => Boolean(value && value !== "Not recorded"))
    .join(", ");
  const range = peak.range ? ` in the ${peak.range}` : "";
  const lists =
    listCount === 0
      ? "It is indexed in the global summit catalogue."
      : `It appears on ${listCount} publisher ${listCount === 1 ? "list" : "lists"} in this catalogue.`;
  const article = /^(?:8|11|18)/.test(elevation) ? "an" : "a";
  return `${peak.name} is ${article} ${elevation} summit${range}${where ? `${peak.range ? "," : " in"} ${where}` : ""}. ${lists} This is a source-derived orientation, not a guide to the route, access or conditions.`;
}

function sourceLabel(listId: string | undefined): string {
  switch (listId) {
    case "nh48":
      return "NH48.info catalog";
    case "co14ers":
      return "14ers.com peak page";
    case "munros":
    case "corbetts":
    case "donalds":
    case "wainwrights":
    case "furths":
    case "grahams":
      return "DoBIH record";
    case "adk46":
      return "Wikipedia peak article";
    case "catskill3500":
      return "Catskill Hiker peak page";
    case "newengland67":
    case "newengland100":
      return "Wikipedia peak article";
    case "northeast115":
      return "Source list record";
    case "georgia4000":
      return "Georgia Appalachian Trail Club peak list";
    case "seven-summits-bass":
    case "seven-summits-messner":
      return "Wikipedia Seven Summits article";
    case "california14ers":
      return "Wikipedia California 14ers list";
    case "state-highpoints":
      return "Highpointers Club state highpoint guide";
    case "uiaa4000":
      return "UIAA 4,000m Alps list";
    case "seven-second-summits-bass":
    case "seven-second-summits-messner":
      return "Wikipedia Seven Second Summits article";
    case "volcanic-seven":
      return "Wikipedia Volcanic Seven Summits article";
    case "eight-thousanders":
      return "Wikipedia eight-thousanders list";
    default:
      return "Catalogue record";
  }
}

export default function PeakDetailPage() {
  const { slug = "" } = useParams();
  const peak = getPeak(slug);
  const navigate = useNavigate();
  const { profile, units, progressFor, trips, completedSlugs, startList } =
    useRecord();
  const [photo, setPhoto] = useState<SourcePhoto | null>(null);

  // The photo index is its own chunk, so it arrives after the facts do.
  useEffect(() => {
    let active = true;
    setPhoto(null);
    loadPlacePhoto(slug).then((next) => {
      if (active) setPhoto(next);
    });
    return () => {
      active = false;
    };
  }, [slug]);

  if (!peak) {
    return (
      <div className="content-page">
        <PageHeader
          eyebrow="Summits / Not found"
          title={
            <>
              No summit <span className="display-italic">record.</span>
            </>
          }
          description={`“${slug}” is not one of the ${PEAKS.length} indexed summits.`}
        />
        <Link to="/summits" className="text-link">
          Back to all summits <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  const lists = getListForPeak(peak);
  const area = areaForPeak(peak);
  const primaryList = lists[0];
  const primaryRank = peakRankInList(peak, primaryList?.id);
  const climbed = completedSlugs.has(peak.slug);
  const peakTrips = getPeakTrips(trips, peak.slug);
  const attempted = !climbed && peakTrips.length > 0;
  const logTarget = `/log?peak=${peak.slug}`;
  const logHref = profile
    ? logTarget
    : `/signin?returnTo=${encodeURIComponent(logTarget)}`;
  const status = climbed ? "Climbed" : attempted ? "Attempted" : "Not climbed";
  const sourceHref = peak.sourceUrl ?? primaryList?.sourceUrl;
  const sourceName = primaryList ? sourceLabel(primaryList.id) : "Wikidata item";
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${peak.lat},${peak.lon}`;
  const displayPhoto = photo;
  const coordinates =
    typeof peak.lat === "number" && typeof peak.lon === "number"
      ? `${peak.lat.toFixed(4)}, ${peak.lon.toFixed(4)}`
      : "Not recorded";
  const { country, region } = splitLocation(peak.location);
  const aboutText = peak.description
    ? peak.description
    : summitAbout(peak, country, region, lists.length, units);

  function startListFor(list: CatalogueList) {
    if (!profile) {
      navigate(
        `/signin?returnTo=${encodeURIComponent(`/lists/${list.slug}?start=1`)}`,
      );
      return;
    }
    startList(list.id);
    navigate(`/lists/${list.slug}`);
  }

  return (
    <div className="content-page content-page--detail">
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/summits">Summits</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">›</span>
          <span aria-current="page">{peak.name}</span>
        </span>
      </nav>

      <article className="peak-detail">
        <header className="peak-hero">
          <div className="peak-hero__intro">
            <p className="eyebrow">
              {primaryList?.title ?? "Global summit index"}
              {typeof primaryRank === "number" ? (
                <>
                  {" "}
                  <span aria-hidden="true">·</span> #{primaryRank}
                </>
              ) : null}
            </p>
            <h1>{peak.name}</h1>
          </div>

          <div className="peak-hero__aside">
            <span
              className={`peak-status${climbed ? " is-climbed" : attempted ? " is-attempted" : ""}`}
            >
              <i aria-hidden="true" />
              {status}
            </span>
            <div className="peak-hero__actions">
              <Link to={logHref} className="button button--bright">
                <Icon name="check" size={16} />
                {climbed ? "Log another climb" : "Log this climb"}
              </Link>
              <SaveButton
                target={{ kind: "peak", slug: peak.slug, name: peak.name }}
              />
              {primaryList ? (
                <Link to={`/lists/${primaryList.slug}`} className="button">
                  <Icon name="list" size={16} /> Open list
                </Link>
              ) : null}
            </div>
          </div>
        </header>

        {displayPhoto ? (
          <div className="peak-photo">
            <SourcePhotoFigure photo={displayPhoto} variant="banner" />
          </div>
        ) : typeof peak.lat === "number" && typeof peak.lon === "number" ? (
          <div className="peak-photo">
            <LocationMap
              lat={peak.lat}
              lon={peak.lon}
              label={peak.name}
              caption={country !== "Not recorded" ? country : "Mapped summit"}
            />
          </div>
        ) : (
          <div className="peak-photo">
            <div className="poi-location-missing">
              <span className="poi-location-panel__label">No mapped summit point</span>
              <strong>Coordinates not recorded</strong>
              <p>
                This summit record has no usable coordinate, so the page does not
                invent a map or distance.
              </p>
            </div>
          </div>
        )}

        <NearYou lat={peak.lat} lon={peak.lon} />

        <dl className="peak-facts" aria-label={`${peak.name} facts`}>
          <div>
            <dt>Activity</dt>
            <dd>Summit ascent</dd>
          </div>
          <div>
            <dt>Country</dt>
            <dd>{country}</dd>
          </div>
          <div>
            <dt>Region</dt>
            <dd>{region}</dd>
          </div>
          <div>
            <dt>Elevation</dt>
            <dd>{formatElevation(peak.elevationM, units, peak.elevationFt)}</dd>
          </div>
          <div>
            <dt>Prominence</dt>
            <dd>
              {formatElevation(peak.prominenceM, units, peak.prominenceFt)}
            </dd>
          </div>
          <div>
            <dt>Standard route</dt>
            <dd>
              {peak.ascent
                ? ascentStyleLabel(peak.ascent)
                : peak.ascentLabel
                  ? "Not classified"
                  : "Not recorded"}
            </dd>
          </div>
          <div>
            <dt>Range</dt>
            <dd>
              {peak.range ? (
                area ? (
                  <Link to={`/areas/${area.slug}`}>{peak.range}</Link>
                ) : (
                  peak.range
                )
              ) : (
                "Unknown"
              )}
            </dd>
          </div>
          <div>
            <dt>Coordinates</dt>
            <dd className="peak-facts__coordinates">{coordinates}</dd>
          </div>
        </dl>

        <section className="poi-about" aria-labelledby="peak-about-title">
          <div className="poi-section-head">
            <p className="eyebrow">The summit</p>
            <h2 id="peak-about-title">About this summit</h2>
            <span className="poi-badge poi-badge--quiet">Source note</span>
          </div>
          <p className="poi-about__copy">{aboutText}</p>
          <p className="poi-about__pending">
            This is a source-derived orientation, not a human-written guide.
            Route grades, access and conditions stay with the linked source.
          </p>
        </section>

        <div className="peak-body">
          <div className="peak-body__main">
            <section className="peak-section">
              <div className="peak-section__head">
                <h2>Your record</h2>
                {peakTrips.length ? (
                  <span>{peakTrips.length} recorded</span>
                ) : null}
              </div>
              {peakTrips.length ? (
                <div className="trip-list">
                  {peakTrips.slice(0, 4).map((trip) => (
                    <Link
                      key={trip.id}
                      to={`/log?trip=${trip.id}`}
                      className="trip-row"
                    >
                      <span>
                        <strong>{formatTripDate(trip)}</strong>
                        <small>
                          {trip.title ||
                            trip.peaks
                              .map(
                                (item) =>
                                  PEAK_NAMES.get(item.slug) ?? item.slug,
                              )
                              .join(", ")}
                        </small>
                      </span>
                      <span className="trip-row__outcome">
                        {climbStyleLabel(tripStyle(trip))}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="detail-copy">
                  Ascents, attempts and notes will appear here.
                </p>
              )}
            </section>

            <section className="peak-section">
              <div className="peak-section__head">
                <h2>Lists</h2>
                {lists.length ? (
                  <span>
                    {lists.length} {lists.length === 1 ? "list" : "lists"}
                  </span>
                ) : (
                  <span>Global index</span>
                )}
              </div>
              {!lists.length ? (
                <p className="detail-copy">
                  No publisher list includes this summit. It comes from the
                  global Wikidata summit index.
                </p>
              ) : null}
              <div className="peak-list-rows">
                {lists.map((list) => {
                  const listState = progressFor(list.id);
                  return (
                    <div className="peak-list-row" key={list.id}>
                      <div className="peak-list-row__copy">
                        <Link to={`/lists/${list.slug}`}>{list.title}</Link>
                        <p>
                          {list.publisher} · {list.edition}
                        </p>
                      </div>
                      {listState.started ? (
                        <div className="peak-list-row__standing">
                          <strong>{listState.percent}%</strong>
                          <span>
                            {listState.completed} of {listState.total}
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="button button--small"
                          onClick={() => startListFor(list)}
                        >
                          <Icon name="list" size={14} /> Start list
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <aside className="peak-body__aside">
            <PlanBlock
              title="Plan the climb."
              links={
                typeof peak.lat === "number" && typeof peak.lon === "number"
                  ? [
                      {
                        label: "Get directions",
                        href: directionsHref,
                        note: "Open the mapped summit point in maps",
                      },
                    ]
                  : []
              }
              note="Terrane records the summit, its facts, its lists and your own ascents. Route grades, beta, access and conditions stay with the source."
            />
          </aside>
        </div>

        <footer className="poi-source peak-source-footer">
          <div>
            <p className="eyebrow">Sources</p>
            <p>
              {sourceHref ? (
                <a href={sourceHref} target="_blank" rel="noreferrer">
                  {sourceName}
                </a>
              ) : (
                sourceName
              )}
              {primaryList ? ` · ${primaryList.publisher}, ${primaryList.edition}` : " · Wikidata summit index"}
              {primaryList?.license ? ` · ${primaryList.license}` : " · CC0 1.0"}
            </p>
            <div className="peak-sources__links">
              {peak.elevationSourceUrl ? (
                <a href={peak.elevationSourceUrl} target="_blank" rel="noreferrer">
                  Elevation source ↗
                </a>
              ) : null}
              {peak.ascentSourceUrl ? (
                <a href={peak.ascentSourceUrl} target="_blank" rel="noreferrer">
                  Route source ↗
                </a>
              ) : null}
            </div>
          </div>
          <div>
            <p className="eyebrow">Checked</p>
            <p>
              {primaryList
                ? "28 November 2026 · publisher-list membership"
                : "3 December 2026 · Wikidata is community data, not a survey"}
            </p>
            <p className="poi-source__note">
              A summit record is not a route, an access check or a conditions
              report. A missing prominence or coordinate stays unknown.
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
