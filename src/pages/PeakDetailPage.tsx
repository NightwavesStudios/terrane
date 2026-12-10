import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import LocationMap from "../components/LocationMap";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import PlanBlock from "../components/PlanBlock";
import SaveButton from "../components/SaveButton";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import {
  PEAK_RECORDS,
  canonicalPeakSlug,
  getPeakRecord,
  peakEvidenceTier,
} from "../data/catalogue";
import { peakDoabilitySource } from "../lib/verifiedPeaks";
import { ascentStyleLabel } from "../lib/ascent";
import {
  peakActivityBasis,
  peakActivityId,
  peakActivityLabel,
} from "../lib/peakActivity";
import { formatElevation } from "../lib/format";
import {
  mountainProjectSearchUrl,
  recreationSearchUrl,
  wikipediaSearchUrl,
} from "../lib/externalLinks";
import { areaForPeak } from "../lib/peakAreas";
import { loadPlacePhoto } from "../lib/placePhoto";
import { useRecord } from "../state/RecordContext";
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
  rosterObjective: boolean,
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
  const context = rosterObjective
    ? "A publisher summit roster states it as an ascent objective."
    : "It is indexed in the global summit catalogue.";
  const article = /^(?:8|11|18)/.test(elevation) ? "an" : "a";
  return `${peak.name} is ${article} ${elevation} summit${range}${where ? `${peak.range ? "," : " in"} ${where}` : ""}. ${context} This is a source-derived orientation, not a guide to the route, access or conditions.`;
}

const EVIDENCE_LABELS = {
  verified: "Verified source",
  source: "Source only",
  identity: "Identity record",
} as const;

export default function PeakDetailPage() {
  const { slug = "" } = useParams();
  const canonical = canonicalPeakSlug(slug);
  const peak = getPeakRecord(slug);
  const doabilitySource = peakDoabilitySource(peak?.slug ?? slug);
  const { units } = useRecord();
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
          eyebrow="Peaks / Not found"
          title={
            <>
              No peak <span className="display-italic">record.</span>
            </>
          }
          description={`“${slug}” is not one of the ${PEAK_RECORDS.length.toLocaleString("en-US")} published summit records.`}
        />
        <Link to="/summits" className="text-link">
          Back to all peaks <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  /* A known short URL redirects to the canonical page instead of serving two
     copies of one summit. */
  if (canonical && canonical !== slug) {
    return <Navigate to={`/peaks/${canonical}`} replace />;
  }

  const tier = peakEvidenceTier(peak);
  const activity = peakActivityId(peak);
  const activityLabel = peakActivityLabel(activity);
  const activityBasis = peakActivityBasis(peak);
  const area = areaForPeak(peak);
  const sourceHref = doabilitySource?.url ?? peak.sourceUrl;
  /* The label must describe the URL it is attached to. */
  const sourceName = doabilitySource
    ? `${doabilitySource.label ?? "Source page"}`
    : peak.sourceUrl?.includes("wikipedia.org")
      ? "Wikipedia article"
      : peak.sourceUrl
        ? "Source record"
        : "Wikidata item";
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${peak.lat},${peak.lon}`;
  const coordinates =
    typeof peak.lat === "number" && typeof peak.lon === "number"
      ? `${peak.lat.toFixed(4)}, ${peak.lon.toFixed(4)}`
      : "Not recorded";
  const { country, region } = splitLocation(peak.location);
  const mountainProject = mountainProjectSearchUrl(peak.name);
  const wikipedia = peak.sourceUrl?.includes("wikipedia.org")
    ? peak.sourceUrl
    : wikipediaSearchUrl(peak.name);
  const recreation = recreationSearchUrl(peak.name, country);
  const aboutText = peak.description
    ? peak.description
    : summitAbout(peak, country, region, Boolean(peak.rosterObjective), units);

  return (
    <div className="content-page content-page--detail">
      <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/summits">Peaks</Link>
        <span className="spot-breadcrumbs__part">
          <span className="spot-breadcrumbs__sep" aria-hidden="true">›</span>
          <span aria-current="page">{peak.name}</span>
        </span>
      </nav>

      <article className="peak-detail">
        <header className="peak-hero">
          <div className="peak-hero__intro">
            <p className="eyebrow">
              {activityLabel ? `${activityLabel} · ` : "Summit record · "}
              {peak.rosterObjective
                ? "Publisher roster objective"
                : "Source-stated route"}
            </p>
            <h1>{peak.name}</h1>
            {tier === "verified" ? null : (
              <p>
                <span className="poi-badge poi-badge--quiet">
                  {EVIDENCE_LABELS[tier]}
                </span>
              </p>
            )}
          </div>

          <div className="peak-hero__aside">
            <div className="peak-hero__actions">
              <SaveButton
                target={{ kind: "peak", slug: peak.slug, name: peak.name }}
              />
            </div>
          </div>
        </header>

        {photo ? (
          <div className="peak-photo">
            <SourcePhotoFigure photo={photo} variant="banner" />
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
            <dd>{activityLabel || "Not recorded"}</dd>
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
                  : activityBasis === "roster"
                    ? "Not recorded (roster objective)"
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
            <p className="eyebrow">The activity</p>
            <h2 id="peak-about-title">About this peak activity</h2>
            <span className="poi-badge poi-badge--quiet">
              {EVIDENCE_LABELS[tier]} note
            </span>
          </div>
          <p className="poi-about__copy">{aboutText}</p>
          <p className="poi-about__pending">
            {tier === "identity"
              ? "This is an identity record: a source names the summit and its coordinate. No ascent route or activity is recorded, so none is claimed."
              : activityBasis === "roster"
                ? `Activity: ${activityLabel}. The publisher roster defines this summit as an ascent objective; it does not state a route character, grade or access.`
                : `Activity: ${activityLabel}, from the source's standard-route description. That is a route character, not a conditions report.`}
          </p>
          <p className="poi-about__pending">
            This is a source-derived orientation, not a human-written guide.
            Route grades, access and conditions stay with the linked source.
          </p>
          <p className="poi-about__pending">
            This summit is published from its source record. The linked source
            establishes the summit and its coordinate; it is not a route guide,
            a conditions report or a guarantee of legal access. Confirm routes,
            closures and permission with the land manager or guidebook before
            travelling.
          </p>
        </section>

        <div className="peak-body">
          <div className="peak-body__main">
            <section className="peak-section">
              <div className="peak-section__head">
                <h2>Source record</h2>
                <span>
                  {peak.rosterObjective ? "Publisher roster" : "Global index"}
                </span>
              </div>
              <p className="detail-copy">
                {peak.rosterObjective
                  ? "This summit is published from a named publisher roster. Terrane records the objective; it does not grant membership or a finisher number."
                  : "This summit comes from the global Wikidata summit index with a source-stated standard route. The index is reach, not a survey."}
              </p>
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
              note="Terrane records the summit and its activity. Route grades, beta, access and conditions stay with the source."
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
              {mountainProject ? (
                <a href={mountainProject} target="_blank" rel="noreferrer">
                  Search Mountain Project ↗
                </a>
              ) : null}
              {wikipedia && wikipedia !== sourceHref ? (
                <a href={wikipedia} target="_blank" rel="noreferrer">
                  {peak.sourceUrl?.includes("wikipedia.org")
                    ? "Wikipedia article ↗"
                    : "Search Wikipedia ↗"}
                </a>
              ) : null}
              {recreation ? (
                <a href={recreation} target="_blank" rel="noreferrer">
                  Search Recreation.gov ↗
                </a>
              ) : null}
            </div>
          </div>
          <div>
            <p className="eyebrow">Checked</p>
            <p>
              {doabilitySource?.checkedAt
                ? `${doabilitySource.class.replaceAll("_", " ")} · source checked ${new Date(doabilitySource.checkedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
                : peak.rosterObjective
                  ? "Publisher roster record · identity only"
                  : "Wikidata identity item · not a survey"}
            </p>
            <p className="poi-source__note">
              A peak activity record is not a route guide, an access check or a
              conditions report. A missing prominence, coordinate or route
              character stays unknown.
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
