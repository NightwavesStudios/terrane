import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import SaveButton from "../components/SaveButton";
import SourcePhotoFigure from "../components/SourcePhotoFigure";
import SpotBreadcrumbs from "../components/SpotBreadcrumbs";
import { getListsForPlace, getPlace, listShortName } from "../data/catalogue";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { fetchApprovedPlace } from "../lib/api";
import {
  climbingSpotKeyFromSlug,
  loadClimbingSpot,
  loadClimbingSpotChildren,
  loadClimbingSpotTrail,
  SPOT_CONTAINER_NOTE,
  SPOT_COORDINATE_LABELS,
  SPOT_VERIFICATION_LABELS,
  SPOT_VERIFICATION_NOTES,
  spotDisciplineDetail,
  spotDisciplineSummary,
  spotRoleLabel,
  verifiedArticleUrl,
  type ClimbingSpot,
  type ClimbingSpotKind,
} from "../lib/climbingSpots";
import { disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel } from "../lib/freshness";
import { loadClimbingSpotPhoto } from "../lib/placePhoto";
import { useRecord } from "../state/RecordContext";
import type { SourcePhoto } from "../types/photos";
import type { Place, PlaceCoverage } from "../types/catalogue";

const COVERAGE_LABELS: Record<PlaceCoverage, string> = {
  verified: "Verified place",
  community: "Community place",
  stub: "Place only",
  restricted: "Location restricted",
};

const COVERAGE_NOTES: Record<PlaceCoverage, string> = {
  verified: "The place identity and boundary come from an official source.",
  community: "Imported or contributed; not an official boundary.",
  stub: "The place exists, but no route list has been sourced yet.",
  restricted: "Exact location is withheld for a sensitive site.",
};

const SPOT_KIND_LABELS = {
  area: "area",
  crag: "crag",
  boulder_area: "bouldering area",
} as const;

/** The verified and moderated place records that predate the spot catalogue. */
function PlaceRecord({ place }: { place: Place }) {
  const { profile, progressFor } = useRecord();
  const lists = getListsForPlace(place.slug);
  const coordinates =
    typeof place.lat === "number" && typeof place.lon === "number"
      ? `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`
      : "Unknown";

  return (
    <div className="content-page content-page--detail">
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
        <h2 id="place-facts-title">What is known.</h2>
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

      <section className="data-card" aria-labelledby="place-lists-title">
        <p className="eyebrow">Lists</p>
        <h2 id="place-lists-title">
          {lists.length
            ? `${lists.length} curated ${lists.length === 1 ? "list" : "lists"}.`
            : "No route list yet."}
        </h2>
        <p>
          Routes are published through lists, each with its own selection rules.
        </p>
        {lists.length ? (
          <div className="list-index">
            {lists.map((list) => {
              const progress = progressFor(list.id);
              return (
                <Link
                  to={`/lists/${list.slug}`}
                  className="list-index__row"
                  key={list.id}
                >
                  <div className="list-index__main">
                    <p className="eyebrow">
                      {list.publisher} · {list.edition}
                    </p>
                    <h2>{list.title}</h2>
                    <p>{list.description}</p>
                    <span className="list-index__meta">
                      {progress.started
                        ? `${progress.completed} climbed`
                        : profile
                          ? "Not started"
                          : "Open to browse"}
                    </span>
                  </div>
                  <div className="list-index__progress">
                    <span className="list-index__value">
                      {progress.started ? `${progress.percent}%` : "—"}
                    </span>
                    <span className="list-index__meter" aria-hidden="true">
                      <i
                        style={{
                          width: `${progress.started ? progress.percent : 0}%`,
                        }}
                      />
                    </span>
                    <small>{listShortName(list)}</small>
                  </div>
                  <Icon name="arrow" size={18} />
                </Link>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="data-card" aria-labelledby="place-sources-title">
        <p className="eyebrow">Sources</p>
        <h2 id="place-sources-title">Where this comes from.</h2>
        <table className="source-table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Kind</th>
              <th scope="col">Licence / checked</th>
            </tr>
          </thead>
          <tbody>
            {place.sources.map((source) => (
              <tr key={source.sourceUrl}>
                <th scope="row">
                  <a href={source.sourceUrl} target="_blank" rel="noreferrer">
                    {source.label ?? source.sourceUrl}
                  </a>
                </th>
                <td data-label="Kind">{source.kind ?? "Source"}</td>
                <td data-label="Licence">
                  {source.license ?? "Licence not stated"}
                  <br />
                  <small>
                    {source.verifiedAt ? `Checked ${source.verifiedAt} · ` : ""}
                    {freshnessLabel(freshnessFor(source.verifiedAt))}
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="page-footnote">
          Terrane is not the official record. External sources may change after
          the checked date.
        </p>
      </section>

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

/** A generated, location-only climbing spot with an outbound Mountain link. */
function SpotRecord({ spot }: { spot: ClimbingSpot }) {
  const direct = spot.mountainProjectId !== null;
  const located = spot.coordinateQuality === "mapped";
  const verified = spot.verification === "verified";
  const articleUrl = verifiedArticleUrl(spot.verifiedArticle);
  const coordinates =
    located && spot.lat !== null && spot.lon !== null
      ? `${spot.lat.toFixed(5)}, ${spot.lon.toFixed(5)}`
      : SPOT_COORDINATE_LABELS[spot.coordinateQuality];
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
      <SpotBreadcrumbs spot={spot} trail={family?.trail ?? []} />

      <PageHeader
        eyebrow={`Climbing areas / ${kindLabel[0].toUpperCase()}${kindLabel.slice(1)}`}
        title={<>{spot.name}.</>}
        actions={
          <SaveButton
            target={{ kind: "spot", slug: spot.slug, name: spot.name }}
          />
        }
      />

      {photo ? <SourcePhotoFigure photo={photo} variant="banner" /> : null}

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
          <dt>Climbing</dt>
          <dd>
            {spot.disciplines.length
              ? spotDisciplineDetail(spot)
              : "No style totals"}
          </dd>
        </div>
        <div>
          <dt>Coordinates</dt>
          <dd className="spot-facts__mono">{coordinates}</dd>
        </div>
        <div>
          <dt>Evidence</dt>
          <dd>
            {verified ? (
              <>
                {SPOT_VERIFICATION_LABELS.verified} ·{" "}
                {articleUrl ? (
                  <a href={articleUrl} target="_blank" rel="noreferrer">
                    {spot.verifiedArticle}
                  </a>
                ) : (
                  spot.verifiedArticle
                )}
              </>
            ) : spot.verification === "recorded" ? (
              spot.hasRecordedClimbs ? (
                spot.climbTotal > 0 ? (
                  <>
                    {SPOT_VERIFICATION_LABELS.recorded} ·{" "}
                    {spot.climbTotal.toLocaleString("en-US")} total
                  </>
                ) : (
                  <>{SPOT_VERIFICATION_LABELS.recorded} · in a descendant area</>
                )
              ) : (
                <>Activity in recorded or verified sub-areas</>
              )
            ) : (
              <>{SPOT_VERIFICATION_LABELS.source} · no recorded climb total</>
            )}
          </dd>
        </div>
      </dl>

      <p className="spot-note">
        {spot.verification === "recorded" && !spot.hasRecordedClimbs
          ? SPOT_CONTAINER_NOTE
          : SPOT_VERIFICATION_NOTES[spot.verification]}
      </p>
      {spot.climbTotal > 0 ? (
        <p className="spot-note">
          Totals include descendant areas, so they are not route counts for
          this record.
        </p>
      ) : null}
      {spot.coordinateQuality === "coarse" ? (
        <p className="spot-note">
          OpenBeta publishes only a whole-degree point here (for example 54,
          -2), so it is kept as source evidence but not used for distance, the
          globe or an OpenStreetMap link.
        </p>
      ) : spot.coordinateQuality === "missing" ? (
        <p className="spot-note">
          OpenBeta publishes no usable coordinate here. The record keeps its
          page and place in the hierarchy but cannot be placed or measured
          from.
        </p>
      ) : null}

      <section className="spot-section" aria-labelledby="spot-children-title">
        <div className="spot-section__head">
          <h2 id="spot-children-title">Sub-areas</h2>
          <span>
            {family === null
              ? "Reading source"
              : `${orderedChildren.length.toLocaleString("en-US")} direct`}
          </span>
        </div>

        {family === null ? (
          <p className="spot-section__status">Reading the source hierarchy…</p>
        ) : null}

        {family && !orderedChildren.length ? (
          <p className="spot-section__status">
            OpenBeta records no sub-areas here. That is not evidence that none
            exist.
          </p>
        ) : null}

        {childGroups.map((group) => {
          const visible = visibleChildren[group.kind];
          const shown = group.children.slice(0, visible);
          return (
            <div className="spot-group" key={group.kind}>
              <div className="spot-group__head">
                <h3>{group.label}</h3>
                <span>{group.children.length.toLocaleString("en-US")}</span>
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

      <section className="spot-section" aria-labelledby="spot-source-title">
        <div className="spot-section__head">
          <h2 id="spot-source-title">Source</h2>
          <span>Checked {CLIMBING_SPOTS_META.generatedAt}</span>
        </div>
        <p className="spot-source__line">
          <a
            href={CLIMBING_SPOTS_META.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            {CLIMBING_SPOTS_META.source}
          </a>
          {" · "}community catalogue{" · "}
          {CLIMBING_SPOTS_META.license}
        </p>
        <div className="spot-links">
          <a
            href={spot.mountainProjectUrl}
            target="_blank"
            rel="noreferrer"
            title={
              direct
                ? "This area's Mountain Project page"
                : "Name search; no area id in the open index"
            }
          >
            {direct ? "Open on Mountain Project" : "Search Mountain Project"}
            <Icon name="arrow" size={14} />
          </a>
          {located && spot.lat !== null && spot.lon !== null ? (
            <a
              href={`https://www.openstreetmap.org/#map=14/${spot.lat}/${spot.lon}`}
              target="_blank"
              rel="noreferrer"
            >
              Open on OpenStreetMap
              <Icon name="arrow" size={14} />
            </a>
          ) : null}
          {articleUrl ? (
            <a href={articleUrl} target="_blank" rel="noreferrer">
              Wikipedia: {spot.verifiedArticle}
              <Icon name="arrow" size={14} />
            </a>
          ) : null}
        </div>
        <p className="page-footnote">
          Terrane stores the name, hierarchy, coordinates and source key only.
          Mountain Project routes, grades, descriptions and photos stay on
          Mountain Project. Verification means an exact English Wikipedia title
          whose Wikidata item is within 2 km and whose categories identify a
          climbing area or climbable landform; it is identity evidence, not an
          access, route or safety check. A header photograph comes from
          Wikimedia Commons, with its author and licence, only on a verified
          record.
        </p>
      </section>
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
  if (place) {
    if (place.kind === "peak") {
      return <Navigate to={`/peaks/${place.slug}`} replace />;
    }
    return <PlaceRecord place={place} />;
  }

  if (spot) return <SpotRecord spot={spot} />;

  if (lookup === "loading") {
    return (
      <div className="content-page" aria-busy="true">
        <PageHeader
          eyebrow="Climbing areas / Loading"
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
      <PageHeader
        eyebrow="Climbing areas / Not found"
        title={
          <>
            No place <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not a published place or climbing area.`}
      />
      <Link to="/climbing" className="text-link">
        Back to climbing areas <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
