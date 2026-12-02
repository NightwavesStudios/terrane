import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import ContributionForm from "../components/ContributionForm";
import Icon from "../components/Icon";
import NearYou from "../components/NearYou";
import PageHeader from "../components/PageHeader";
import PlanBlock from "../components/PlanBlock";
import SaveButton from "../components/SaveButton";
import SpotBreadcrumbs from "../components/SpotBreadcrumbs";
import { getListsForPlace, getPlace, listShortName } from "../data/catalogue";
import { CLIMBING_SPOTS_META } from "../data/climbingSpotsMeta";
import { fetchApprovedPlace } from "../lib/api";
import {
  climbingSpotKeyFromSlug,
  loadClimbingSpot,
  loadClimbingSpotChildren,
  loadClimbingSpotTrail,
  SPOT_COORDINATE_LABELS,
  spotDisciplineDetail,
  spotDisciplineSummary,
  spotRoleLabel,
  type ClimbingSpot,
} from "../lib/climbingSpots";
import { disciplineLabel } from "../lib/disciplines";
import { freshnessFor, freshnessLabel } from "../lib/freshness";
import { useRecord } from "../state/RecordContext";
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

/** A generated, location-only climbing spot with an outbound Mountain link. */
function SpotRecord({ spot }: { spot: ClimbingSpot }) {
  const direct = spot.mountainProjectId !== null;
  const located = spot.coordinateQuality === "mapped";
  const coordinates =
    located && spot.lat !== null && spot.lon !== null
      ? `${spot.lat.toFixed(5)}, ${spot.lon.toFixed(5)}`
      : SPOT_COORDINATE_LABELS[spot.coordinateQuality];
  const kindLabel = SPOT_KIND_LABELS[spot.kind];
  const [family, setFamily] = useState<{
    trail: ClimbingSpot[];
    children: ClimbingSpot[];
  } | null>(null);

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

  const orderedChildren = family
    ? [...family.children].sort((left, right) => {
        const order = { area: 0, crag: 1, boulder_area: 2 } as const;
        return (
          order[left.kind] - order[right.kind] ||
          left.name.localeCompare(right.name)
        );
      })
    : [];
  const childrenByKind = family?.children.reduce(
    (counts, child) => {
      counts[child.kind] += 1;
      return counts;
    },
    { area: 0, crag: 0, boulder_area: 0 },
  );

  return (
    <div className="content-page content-page--detail">
      <Link to="/places?tab=spots" className="back-link">
        <Icon name="arrow" size={15} /> Back to climbing areas
      </Link>

      {family ? <SpotBreadcrumbs spot={spot} trail={family.trail} /> : null}

      <PageHeader
        eyebrow={`Places / ${kindLabel[0].toUpperCase()}${kindLabel.slice(1)}`}
        title={<>{spot.name}.</>}
        description="A climbing location in the OpenBeta hierarchy."
        actions={
          <SaveButton
            target={{ kind: "spot", slug: spot.slug, name: spot.name }}
          />
        }

      />

      <NearYou
        lat={located ? spot.lat : null}
        lon={located ? spot.lon : null}
      />

      <section className="data-card" aria-labelledby="spot-facts-title">
        <p className="eyebrow">Location</p>
        <h2 id="spot-facts-title">Where it is.</h2>
        <dl className="peak-facts">
          <div>
            <dt>Country</dt>
            <dd>{spot.country}</dd>
          </div>
          <div>
            <dt>Region</dt>
            <dd>{spot.region || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Type</dt>
            <dd>{kindLabel[0].toUpperCase() + kindLabel.slice(1)}</dd>
          </div>
          <div>
            <dt>Hierarchy</dt>
            <dd>
              {family
                ? spotRoleLabel(spot, { children: family.children.length })
                : "Reading the source hierarchy"}
            </dd>
          </div>
          <div>
            <dt>Disciplines</dt>
            <dd>
              {spot.disciplines.length
                ? spotDisciplineDetail(spot)
                : "Not recorded"}
            </dd>
          </div>
          <div>
            <dt>Coordinates</dt>
            <dd>{coordinates}</dd>
          </div>
        </dl>
        <PlanBlock
          title="Plan a session."
          links={[
            {
              label: direct
                ? "Open on Mountain Project"
                : "Search Mountain Project",
              href: spot.mountainProjectUrl,
              note: direct
                ? "This area's Mountain Project page"
                : "Name search; no area id in the open index",
            },
            ...(located && spot.lat !== null && spot.lon !== null
              ? [
                  {
                    label: "Open the area on OpenStreetMap",
                    href: `https://www.openstreetmap.org/#map=14/${spot.lat}/${spot.lon}`,
                    note: "Mapped location from OpenBeta",
                  },
                ]
              : []),
          ]}
          note="Terrane holds the location and the source's discipline totals. Route detail, grades and access stay off-site."
        />
        {spot.disciplines.length ? (
          <p className="page-footnote">
            Discipline labels and counts come from OpenBeta&apos;s aggregate for
            this area, including descendant areas; they are not a route count for
            this wall.
          </p>
        ) : null}
        {spot.coordinateQuality === "coarse" ? (
          <p className="page-footnote">
            The source publishes only a whole-degree coordinate for this record
            (for example 54, -2). It is kept as source evidence but not used for
            distance, an OpenStreetMap link or the globe.
          </p>
        ) : spot.coordinateQuality === "missing" ? (
          <p className="page-footnote">
            The source publishes no usable coordinate for this record. It keeps
            its page and hierarchy, but it is not placed on the globe and cannot
            be measured from.
          </p>
        ) : null}
      </section>

      <section className="data-card" aria-labelledby="spot-children-title">
        <p className="eyebrow">Hierarchy</p>
        <h2 id="spot-children-title">
          {family === null
            ? "Reading sub-areas."
            : family.children.length
              ? `${family.children.length} direct ${
                  family.children.length === 1 ? "record" : "records"
                } in the source hierarchy.`
              : "No sub-areas recorded."}
        </h2>
        <p>
          These are the records OpenBeta declares directly beneath this spot.
          Each keeps its own page and stays in the same catalogue search. The
          globe adds areas at regional zooms and leaf crags at a local zoom; it
          never invents a level that the source does not publish.
        </p>
        {childrenByKind ? (
          <p className="spot-child-counts">
            {childrenByKind.area
              ? `${childrenByKind.area} ${
                  childrenByKind.area === 1 ? "area" : "areas"
                }`
              : ""}
            {childrenByKind.area &&
            (childrenByKind.crag || childrenByKind.boulder_area)
              ? " · "
              : ""}
            {childrenByKind.crag
              ? `${childrenByKind.crag} ${
                  childrenByKind.crag === 1 ? "crag" : "crags"
                }`
              : ""}
            {childrenByKind.crag && childrenByKind.boulder_area ? " · " : ""}
            {childrenByKind.boulder_area
              ? `${childrenByKind.boulder_area} ${
                  childrenByKind.boulder_area === 1
                    ? "bouldering area"
                    : "bouldering areas"
                }`
              : ""}
          </p>
        ) : null}
        {family === null ? null : orderedChildren.length ? (
          <div className="spot-children">
            {orderedChildren.map((child) => (
              <Link
                to={`/places/${child.slug}`}
                className="spot-child"
                key={child.key}
              >
                <div>
                  <p className="eyebrow">
                    {spotRoleLabel(child, {
                      children: child.childBuckets.length,
                    })}{" "}
                    · {child.country}
                  </p>
                  <h2>{child.name}</h2>
                  <p>
                    {spotDisciplineSummary(child)
                      ? `${spotDisciplineSummary(child)} · `
                      : ""}
                    {child.region}
                  </p>
                </div>
                <span className="spot-child__meta">
                  {child.childBuckets.length
                    ? `${child.childBuckets.length} child shard${
                        child.childBuckets.length === 1 ? "" : "s"
                      }`
                    : child.mountainProjectId
                      ? "MP linked"
                      : "OpenBeta only"}
                  <br />
                  <small>
                    {child.lat !== null && child.lon !== null
                      ? `${child.lat.toFixed(3)}, ${child.lon.toFixed(3)}`
                      : "No coordinates"}
                  </small>
                </span>
                <Icon name="arrow" size={18} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="detail-copy">
            The open index records no sub-areas under this spot. That is not
            evidence that none exist.
          </p>
        )}
        <p className="page-footnote">
          <Link to="/places?tab=spots" className="text-link">
            Browse top-level climbing areas
          </Link>
          .
        </p>
      </section>

      <section className="data-card" aria-labelledby="spot-source-title">
        <p className="eyebrow">Source</p>
        <h2 id="spot-source-title">Where this comes from.</h2>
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
                  href={CLIMBING_SPOTS_META.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {CLIMBING_SPOTS_META.source}
                </a>
              </th>
              <td data-label="Kind">Community catalogue</td>
              <td data-label="Licence">
                {CLIMBING_SPOTS_META.license}
                <br />
                <small>
                  Checked {CLIMBING_SPOTS_META.generatedAt} ·{" "}
                  {freshnessLabel(
                    freshnessFor(CLIMBING_SPOTS_META.generatedAt),
                  )}
                </small>
              </td>
            </tr>
          </tbody>
        </table>
        <p className="page-footnote">
          Terrane stores the place name, hierarchy, coordinates and source key
          only. Mountain Project descriptions, routes, grades and photos are not
          copied. Mountain Project&apos;s terms prohibit crawling its site; the
          area id comes from OpenBeta&apos;s open dataset.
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
          eyebrow="Places / Loading"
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
        eyebrow="Places / Not found"
        title={
          <>
            No place <span className="display-italic">record.</span>
          </>
        }
        description={`“${slug}” is not a published place or climbing area.`}
      />
      <Link to="/places" className="text-link">
        Back to places <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
