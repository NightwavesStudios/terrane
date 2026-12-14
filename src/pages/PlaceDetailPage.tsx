import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import LocationMap from "../components/LocationMap";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import SaveButton from "../components/SaveButton";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import SpotBreadcrumbs from "../components/SpotBreadcrumbs";
import { getPlace } from "../data/places";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { fetchApprovedPlace } from "../lib/api";
import {
  climbingSpotKeyFromSlug,
  loadClimbingSpot,
  loadClimbingSpotChildren,
  loadClimbingSpotTrail,
  showsOsmOnlyBadge,
  OSM_ONLY_LABEL,
  SOURCE_ONLY_LABEL,
  CLIMBING_TYPE_UNKNOWN_LABEL,
  hasUnknownClimbingType,
  SPOT_COORDINATE_LABELS,
  SPOT_DISCIPLINE_LABELS,
  spotDisciplineDetail,
  spotDisciplineSummary,
  spotRoleLabel,
  verifiedArticleUrl,
  type ClimbingSpot,
  type ClimbingSpotKind,
} from "../lib/climbingSpots";
import { activityLabel } from "../lib/climbingActivities";
import {
  spotMarkerBackground,
  spotMarkerSegments,
} from "../lib/spotMarker";
import { disciplineLabel } from "../lib/disciplines";
import {
  recreationSearchUrl,
  wikipediaSearchUrl,
} from "../lib/externalLinks";
import { freshnessFor, freshnessLabel } from "../lib/freshness";
import { loadClimbingSpotPhoto } from "../lib/placePhoto";
import { climbingPlaceMeta } from "../lib/siteMeta";
import type { SourcePhoto } from "../types/photos";
import type { Place, PlaceCoverage } from "../types/catalogue";

const COVERAGE_LABELS: Record<PlaceCoverage, string> = {
  verified: "Verified place",
  community: "Community place",
  stub: "Place only",
  restricted: "Location restricted",
};

const COVERAGE_NOTES: Record<PlaceCoverage, string> = {
  verified: "Name and boundary come from an official source.",
  community: "Imported or contributed; not an official boundary.",
  stub: "The place exists; no route is sourced yet.",
  restricted: "The exact location is withheld.",
};

const SPOT_KIND_LABELS = {
  area: "area",
  crag: "crag",
  boulder_area: "bouldering area",
} as const;

/** The verified and moderated place records that predate the spot catalogue. */
function PlaceRecord({ place }: { place: Place }) {
  const coordinates =
    typeof place.lat === "number" && typeof place.lon === "number"
      ? `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`
      : "Unknown";

  const placeMeta = climbingPlaceMeta({
    slug: place.slug,
    name: place.name,
    kind: place.kind,
    country: place.country ?? "",
    region: place.region ?? "",
    lat: place.lat ?? null,
    lon: place.lon ?? null,
    styles: place.disciplines.map(disciplineLabel),
  });

  return (
    <div className="content-page content-page--detail">
      <PageMetaTags meta={placeMeta} />
      <Link to="/places" className="back-link">
        <Icon name="arrow" size={15} /> Back to places
      </Link>

      <PageHeader
        eyebrow={`Places / ${place.kind.replace("_", " ")}`}
        title={<>{place.name}.</>}
        description={place.summary}
        actions={
          <SaveButton
            target={{ kind: "place", slug: place.slug, name: place.name }}
          />
        }
        aside={
          <div className="status-card">
            <span className="status-card__label">Coverage</span>
            <strong>{COVERAGE_LABELS[place.coverage]}</strong>
            <span>{COVERAGE_NOTES[place.coverage]}</span>
          </div>
        }
      />

      <NearYou lat={place.lat} lon={place.lon} />

      <section className="data-card" aria-labelledby="place-facts-title">
        <p className="eyebrow">Place</p>
        <h2 id="place-facts-title">Facts</h2>
        <dl className="peak-facts">
          <div>
            <dt>Region</dt>
            <dd>{place.region ?? "Unknown"}</dd>
          </div>
          <div>
            <dt>Coordinates</dt>
            <dd>{coordinates}</dd>
          </div>
          <div>
            <dt>Disciplines</dt>
            <dd>
              {place.disciplines.length
                ? place.disciplines.map(disciplineLabel).join(" · ")
                : "Unknown"}
            </dd>
          </div>
        </dl>
        {place.facts && Object.keys(place.facts).length ? (
          <p className="detail-copy">
            {Object.entries(place.facts)
              .map(([key, value]) => `${key}: ${value}`)
              .join(" · ")}
          </p>
        ) : null}
      </section>

      <footer className="poi-source">
        <div>
          <p className="eyebrow">Sources</p>
          <ul>
            {place.sources.map((source) => (
              <li key={source.sourceUrl}>
                <a href={source.sourceUrl} target="_blank" rel="noreferrer">
                  {source.label ?? source.sourceUrl}
                </a>
                <small>
                  {source.license ?? "Licence not stated"}
                  {source.verifiedAt
                    ? ` · checked ${source.verifiedAt} · ${freshnessLabel(
                        freshnessFor(source.verifiedAt),
                      )}`
                    : ""}
                </small>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="eyebrow">Note</p>
          <p className="poi-source__note">
            Terrane is not the official record. Sources can change after the
            checked date.
          </p>
        </div>
      </footer>

      <ContributionForm
        mode="correction"
        targetSlug={place.slug}
        targetName={place.name}
      />
    </div>
  );
}

const CHILD_PAGE = 24;

/** Destinations first, then the areas that only exist to contain them. */
const CHILD_KIND_ORDER: ClimbingSpotKind[] = ["crag", "boulder_area", "area"];

const CHILD_KIND_LABELS: Record<ClimbingSpotKind, string> = {
  crag: "Crags",
  boulder_area: "Bouldering areas",
  area: "Areas",
};

/** The role label without the repeated "climbing" in a list of areas. */
function shortSpotRole(child: ClimbingSpot): string {
  const role = spotRoleLabel(child, {
    children: child.childBuckets.length,
  });
  return role === "Climbing area"
    ? "Area"
    : role === "Regional climbing area"
      ? "Regional area"
      : role === "Climbing destination"
        ? "Destination"
        : role;
}

/** A short, source-derived orientation; never presented as human editorial. */
function climbingAbout(spot: ClimbingSpot): string {
  const kind = SPOT_KIND_LABELS[spot.kind];
  const where = spot.region
    ? `${spot.region.split(" › ")[0]}, ${spot.country}`
    : spot.country;
  return `A ${kind} in ${where}.`;
}

/**
 * The spot's own pie: its weights divided by their own sum, so the slices sum
 * to 100% for this place. The colours are the map marker's colours and the
 * splits are the marker's splits, so the page and the map agree. A place with
 * one discipline shows the solid marker colour instead of a pie.
 */
function SpotSharePie({ spot }: { spot: ClimbingSpot }) {
  const segments = spotMarkerSegments(spot.disciplines);
  if (!segments.length) return null;
  return (
    <section className="spot-share" aria-label="Share of this area's climbing">
      <span
        className="spot-share__pie"
        style={{ background: spotMarkerBackground(segments) }}
        aria-hidden="true"
      />
      <div>
        <h2>Share of this area</h2>
        <p>
          {segments.length === 1
            ? "One discipline, so the marker is one colour."
            : "Weighted by the routes each discipline records."}
        </p>
        <ul className="spot-share__legend">
          {segments.map((segment) => (
            <li key={segment.key}>
              <span
                className="spot-share__dot"
                style={{ background: segment.color }}
                aria-hidden="true"
              />
              {activityLabel(segment.key)}{" "}
              <small>{segment.percent}%</small>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A generated, location-only climbing spot with an outbound Mountain link. */
function SpotRecord({ spot }: { spot: ClimbingSpot }) {
  const direct = spot.mountainProjectId !== null;
  /* The footer must cite the page the row actually came from: an OpenBeta
     catalogue row or a Mountain Project area directory row. */
  const citesMountainProject =
    spot.sourceUrl?.includes("mountainproject.com") ?? false;
  const located = spot.coordinateQuality === "mapped";
  const articleUrl = verifiedArticleUrl(spot.verifiedArticle);
  const wikipediaSearch = wikipediaSearchUrl(spot.name);
  const recreation = recreationSearchUrl(spot.name, spot.country);
  const coordinates =
    located && spot.lat !== null && spot.lon !== null
      ? `${spot.lat.toFixed(5)}, ${spot.lon.toFixed(5)}`
      : SPOT_COORDINATE_LABELS[spot.coordinateQuality];
  const directionsHref =
    located && spot.lat !== null && spot.lon !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lon}`
      : null;
  const kindLabel = SPOT_KIND_LABELS[spot.kind];
  const [photo, setPhoto] = useState<SourcePhoto | null>(null);
  const [family, setFamily] = useState<{
    trail: ClimbingSpot[];
    children: ClimbingSpot[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPhoto(null);
    loadClimbingSpotPhoto(spot.key).then((next) => {
      if (!cancelled) setPhoto(next);
    });
    return () => {
      cancelled = true;
    };
  }, [spot.key]);
  const [visibleChildren, setVisibleChildren] = useState<
    Record<ClimbingSpotKind, number>
  >({ crag: CHILD_PAGE, boulder_area: CHILD_PAGE, area: CHILD_PAGE });

  useEffect(() => {
    let cancelled = false;
    setFamily(null);
    Promise.all([
      loadClimbingSpotTrail(spot),
      loadClimbingSpotChildren(spot),
    ])
      .then(([trail, children]) => {
        if (!cancelled) setFamily({ trail, children });
      })
      .catch(() => {
        if (!cancelled) setFamily({ trail: [], children: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [spot]);

  useEffect(() => {
    setVisibleChildren({
      crag: CHILD_PAGE,
      boulder_area: CHILD_PAGE,
      area: CHILD_PAGE,
    });
  }, [spot]);

  /* The title names the place, its type and where it sits in the published
     hierarchy, then its point. Two source rows can share a name and a region,
     so the point is what keeps two titles apart. */
  const spotMeta = climbingPlaceMeta({
    slug: spot.slug,
    name: spot.name,
    kind: spot.kind,
    country: spot.country,
    region: spot.region,
    lat: spot.lat,
    lon: spot.lon,
    trail: (family?.trail ?? []).map((parent) => parent.name),
    styles: spot.disciplines.map(
      (discipline) => SPOT_DISCIPLINE_LABELS[discipline.id],
    ),
    image: photo?.src ?? null,
  });

  const orderedChildren = family
    ? [...family.children].sort((left, right) =>
        left.name.localeCompare(right.name),
      )
    : [];
  const childGroups = CHILD_KIND_ORDER.map((kind) => ({
    kind,
    label: CHILD_KIND_LABELS[kind],
    children: orderedChildren.filter((child) => child.kind === kind),
  })).filter((group) => group.children.length > 0);
  return (
    <div className="content-page content-page--detail">
      <PageMetaTags meta={spotMeta} />
      <SpotBreadcrumbs spot={spot} trail={family?.trail ?? []} />

      <PageHeader
        eyebrow={`Climbing places / ${kindLabel[0].toUpperCase()}${kindLabel.slice(1)}`}
        title={spot.name}
        actions={
          <SaveButton
            target={{ kind: "spot", slug: spot.slug, name: spot.name }}
          />
        }
      />

      {hasUnknownClimbingType(spot) ? (
        <p className="osm-only">
          <span className="osm-only__badge">
            {CLIMBING_TYPE_UNKNOWN_LABEL}
          </span>
          {spot.sourceUrl ? (
            <a
              href={spot.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="spot-verification__source"
            >
              Climbing source page <Icon name="arrow" size={12} />
            </a>
          ) : null}
          <span>
            The source page does not say which climbing type this place has.
            Access not checked.
          </span>
        </p>
      ) : null}

      {showsOsmOnlyBadge(spot) && !hasUnknownClimbingType(spot) ? (
        <p className="osm-only">
          <span className="osm-only__badge">{OSM_ONLY_LABEL}</span>
          {spot.sourceUrl ? (
            <a
              href={spot.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="spot-verification__source"
            >
              {spot.sourceTier === 2
                ? "OpenStreetMap element page"
                : "Climbing source page"}{" "}
              <Icon name="arrow" size={12} />
            </a>
          ) : null}
          <span>
            {spot.sourceTier === 2
              ? "OpenStreetMap location (ODbL). Access not checked."
              : "Listed from its source page. Access not checked."}
          </span>
        </p>
      ) : null}

      {spot.sourceTier === 3 ? (
        <p className="osm-only">
          <span className="osm-only__badge">{SOURCE_ONLY_LABEL}</span>
          {spot.sourceUrl ? (
            <a
              href={spot.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="spot-verification__source"
            >
              Climbing source page <Icon name="arrow" size={12} />
            </a>
          ) : null}
          <span>
            Listed from its own source page. Access not checked.
          </span>
        </p>
      ) : null}

      {spot.doabilitySource ? (
        <div className="spot-verification">
          <a
            href={spot.doabilitySource.url}
            target="_blank"
            rel="noreferrer"
            className="spot-verification__source"
          >
            Source page <Icon name="arrow" size={12} />
          </a>
        </div>
      ) : null}

      {photo ? (
        <SourcePhotoFigure photo={photo} variant="banner" />
      ) : located && spot.lat !== null && spot.lon !== null ? (
        <LocationMap
          lat={spot.lat}
          lon={spot.lon}
          label={spot.name}
          caption={`${kindLabel} · ${spot.country}`}
        />
      ) : (
        <div className="poi-location-missing" aria-label="No mapped location">
          <span className="poi-location-panel__label">No mapped coordinate</span>
          <strong>{coordinates}</strong>
          <p>No usable point is published.</p>
        </div>
      )}

      <NearYou
        lat={located ? spot.lat : null}
        lon={located ? spot.lon : null}
      />

      <dl className="spot-facts">
        <div>
          <dt>Country</dt>
          <dd>{spot.country}</dd>
        </div>
        <div>
          <dt>Region</dt>
          <dd>{spot.region || "Not recorded"}</dd>
        </div>
        <div>
          <dt>Activity</dt>
          <dd>
            {spot.kind === "boulder_area" ? "Bouldering" : "Rock climbing"}
            {" · "}
            {spot.disciplines.length
              ? spotDisciplineDetail(spot)
              : "No style totals"}
          </dd>
        </div>
        <div>
          <dt>Coordinates</dt>
          <dd className="spot-facts__mono">{coordinates}</dd>
        </div>
      </dl>

      <SpotSharePie spot={spot} />

      <div className="spot-links spot-links--actions">
        <a
          href={spot.mountainProjectUrl}
          target="_blank"
          rel="noreferrer"
          title={
            direct
              ? "This area's Mountain Project page"
              : "Search this area on Mountain Project"
          }
        >
          {direct ? "Open on Mountain Project" : "Search Mountain Project"}
          <Icon name="arrow" size={14} />
        </a>
        {spot.openBetaUrl ? (
          <a
            href={spot.openBetaUrl}
            target="_blank"
            rel="noreferrer"
            title="This area's exact OpenBeta source page"
          >
            OpenBeta area page
            <Icon name="arrow" size={14} />
          </a>
        ) : null}
        {articleUrl ? (
          <a href={articleUrl} target="_blank" rel="noreferrer">
            Wikipedia: {spot.verifiedArticle}
            <Icon name="arrow" size={14} />
          </a>
        ) : wikipediaSearch ? (
          <a href={wikipediaSearch} target="_blank" rel="noreferrer">
            Search Wikipedia
            <Icon name="arrow" size={14} />
          </a>
        ) : null}
        {recreation ? (
          <a href={recreation} target="_blank" rel="noreferrer">
            Search Recreation.gov
            <Icon name="arrow" size={14} />
          </a>
        ) : null}
        {directionsHref ? (
          <a href={directionsHref} target="_blank" rel="noreferrer">
            Get directions
            <Icon name="arrow" size={14} />
          </a>
        ) : null}
      </div>

      <section className="poi-about" aria-labelledby="spot-about-title">
        <div className="poi-section-head">
          <h2 id="spot-about-title">About this climbing area</h2>
        </div>
        <p className="poi-about__copy">{climbingAbout(spot)}</p>
      </section>

      {spot.coordinateQuality === "coarse" ? (
        <p className="spot-note">
          OpenBeta gives only a whole-degree point here, so this place is not
          used for distance or the globe.
        </p>
      ) : spot.coordinateQuality === "missing" ? (
        <p className="spot-note">
          OpenBeta gives no usable coordinate here, so this place cannot be
          mapped or measured.
        </p>
      ) : null}

      <section className="spot-section" aria-labelledby="spot-children-title">
        <div className="spot-section__head">
          <h2 id="spot-children-title">Sub-areas</h2>
          <span>
            {family === null
              ? "Loading…"
              : `${orderedChildren.length.toLocaleString("en-US")} mapped sub-areas`}
          </span>
        </div>

        {family && !orderedChildren.length ? (
          <p className="spot-section__status">No sub-areas are recorded.</p>
        ) : null}

        {childGroups.map((group) => {
          const visible = visibleChildren[group.kind];
          const shown = group.children.slice(0, visible);
          return (
            <div className="spot-group" key={group.kind}>
              <div className="spot-group__head">
                <h3>{group.label}</h3>
                <span>
                  {group.children.length.toLocaleString("en-US")} mapped
                </span>
              </div>
              <div className="spot-list">
                {shown.map((child) => (
                  <Link
                    to={`/places/${child.slug}`}
                    className="spot-list__row"
                    key={child.key}
                  >
                    <div className="spot-list__main">
                      <h4>{child.name}</h4>
                      <p>
                        {shortSpotRole(child)}
                        {" · "}
                        {spotDisciplineSummary(child) || "No style totals"}
                      </p>
                    </div>
                    <Icon name="arrow" size={16} />
                  </Link>
                ))}
              </div>
              {group.children.length > visible ? (
                <div className="form-actions">
                  <button
                    type="button"
                    className="button"
                    onClick={() =>
                      setVisibleChildren((counts) => ({
                        ...counts,
                        [group.kind]: counts[group.kind] + CHILD_PAGE,
                      }))
                    }
                  >
                    Show {Math.min(CHILD_PAGE, group.children.length - visible)}{" "}
                    more {group.label.toLowerCase()}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </section>

      <footer className="poi-source">
        <div>
          <p className="eyebrow">Sources</p>
          {citesMountainProject ? (
            <p>
              <a
                href={spot.mountainProjectUrl}
                target="_blank"
                rel="noreferrer"
              >
                Mountain Project
              </a>{" "}
              · public area directory · name, point and hierarchy only
            </p>
          ) : (
            <p>
              <a
                href={CLIMBING_SPOTS_META.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                {CLIMBING_SPOTS_META.source}
              </a>{" "}
              · community catalogue · {CLIMBING_SPOTS_META.license}
            </p>
          )}
        </div>
        <div>
          <p className="eyebrow">Checked</p>
          <p>
            {CLIMBING_SPOTS_META.generatedAt} ·{" "}
            {citesMountainProject
              ? "Mountain Project area directory"
              : "OpenBeta area and activity totals"}
          </p>
          <p className="poi-source__note">
            Grades, access and conditions come from the linked source. Check
            before you go.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default function PlaceDetailPage() {
  const { slug = "" } = useParams();
  const staticPlace = getPlace(slug);
  const [remotePlace, setRemotePlace] = useState<Place | null>(null);
  const [spot, setSpot] = useState<ClimbingSpot | null>(null);
  const [lookup, setLookup] = useState<"idle" | "loading" | "missing">(
    staticPlace ? "idle" : "loading",
  );

  useEffect(() => {
    if (staticPlace) {
      setRemotePlace(null);
      setSpot(null);
      setLookup("idle");
      return;
    }

    let cancelled = false;
    setRemotePlace(null);
    setSpot(null);
    setLookup("loading");

    if (climbingSpotKeyFromSlug(slug)) {
      loadClimbingSpot(slug)
        .then((found) => {
          if (cancelled) return;
          setSpot(found ?? null);
          setLookup(found ? "idle" : "missing");
        })
        .catch(() => {
          if (!cancelled) setLookup("missing");
        });
    } else {
      fetchApprovedPlace(slug)
        .then((place) => {
          if (cancelled) return;
          setRemotePlace(place);
          setLookup(place ? "idle" : "missing");
        })
        .catch(() => {
          if (!cancelled) setLookup("missing");
        });
    }

    return () => {
      cancelled = true;
    };
  }, [slug, staticPlace]);

  const place = staticPlace ?? remotePlace;
  if (place) return <PlaceRecord place={place} />;

  if (spot) return <SpotRecord spot={spot} />;

  if (lookup === "loading") {
    return (
      <div className="content-page" aria-busy="true">
        <PageMetaTags
          meta={{
            title: `Reading “${slug}” — Terrane`,
            description: `Looking up the climbing place “${slug}”.`,
            path: `/places/${slug}`,
            private: true,
          }}
        />
        <PageHeader
          eyebrow="Climbing places / Loading"
          title={
            <>
              Reading the place <span className="display-italic">record.</span>
            </>
          }
          description={`Looking up “${slug}”.`}
        />
      </div>
    );
  }

  return (
    <div className="content-page">
      <PageMetaTags
        meta={{
          title: `No place “${slug}” — Terrane`,
          description: `No climbing place has the address “${slug}”.`,
          path: `/places/${slug}`,
          private: true,
        }}
      />
      <PageHeader
        eyebrow="Climbing places / Not found"
        title={
          <>
            No place <span className="display-italic">record.</span>
          </>
        }
        description={`No climbing place has the address “${slug}”.`}
      />
      <Link to="/climbing" className="text-link">
        Back to climbing places <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
