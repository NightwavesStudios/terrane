import { Link, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import { PEAKS } from "../data/lists";
import {
  DISCOVERY_KIND_META,
  WHITE_MOUNTAINS_PLACES,
  WHITE_MOUNTAINS_REGION,
  categoryLabel,
  familyForCategory,
  getPlace,
  kindLabel,
  placeKind,
  placesInCategory,
} from "../data/whiteMountains";
import { formatElevation } from "../lib/format";
import { distanceKm } from "../lib/geo";
import { useRecord } from "../state/RecordContext";

export default function PlaceDetailPage() {
  const { slug = "" } = useParams();
  const { units } = useRecord();
  const place = getPlace(slug);

  if (!place) {
    return (
      <div className="content-page">
        <PageHeader
          eyebrow="Places / Not found"
          title={
            <>
              No place <span className="display-italic">record.</span>
            </>
          }
          description={`“${slug}” is not one of the ${WHITE_MOUNTAINS_PLACES.length} White Mountains discovery places.`}
        />
        <Link to="/" className="text-link">
          Back to the map <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  const coordinates = `${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}`;
  const kind = placeKind(place);

  const nearbyPeaks = PEAKS.flatMap((peak) => {
    if (typeof peak.lat !== "number" || typeof peak.lon !== "number") return [];
    const km = distanceKm(place.lat, place.lon, peak.lat, peak.lon);
    return km <= 25 ? [{ peak, km }] : [];
  })
    .sort((a, b) => a.km - b.km)
    .slice(0, 4);

  const nearbyPlaces = placesInCategory(place.category)
    .flatMap((candidate) => {
      if (candidate.slug === place.slug) return [];
      return [
        {
          place: candidate,
          km: distanceKm(place.lat, place.lon, candidate.lat, candidate.lon),
        },
      ];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, 3);

  return (
    <div className="content-page content-page--detail">
      <Link to="/" className="back-link">
        <Icon name="arrow" size={15} /> Back to the map
      </Link>

      <article className="peak-detail place-detail">
        <header className="peak-hero">
          <div className="peak-hero__intro">
            <p className="eyebrow">
              {categoryLabel(place.category)} · {WHITE_MOUNTAINS_REGION.name}
            </p>
            <h1>{place.name}</h1>
            <p className="peak-hero__lede">{place.summary}</p>
          </div>

          <div className="peak-hero__aside">
            <Link
              to={`/places?kind=${familyForCategory(place.category).id}`}
              className="place-category"
            >
              {categoryLabel(place.category)}
            </Link>
            <div className="peak-hero__actions">
              <Link
                to={`/?place=${place.slug}`}
                className="button button--bright"
              >
                <Icon name="pin" size={16} /> See on map
              </Link>
            </div>
            <p className="peak-hero__note">
              {kind === "area"
                ? "An area record, not a summit and not a point on the map."
                : "A discovery place, not a summit. It does not change your peak record."}
            </p>
          </div>
        </header>

        <dl className="peak-facts" aria-label={`${place.name} facts`}>
          <div>
            <dt>Place type</dt>
            <dd>{categoryLabel(place.category)}</dd>
          </div>
          <div>
            <dt>Record</dt>
            <dd>
              {kindLabel(kind)} — {DISCOVERY_KIND_META[kind].note}
            </dd>
          </div>
          <div>
            <dt>Region</dt>
            <dd>{WHITE_MOUNTAINS_REGION.shortName}</dd>
          </div>
          <div>
            <dt>Access</dt>
            <dd className="place-facts__access">{place.access}</dd>
          </div>
          <div>
            <dt>Coordinates</dt>
            <dd className="peak-facts__coordinates">{coordinates}</dd>
          </div>
        </dl>

        <div className="peak-body">
          <div className="peak-body__main">
            <section className="peak-section">
              <div className="peak-section__head">
                <h2>Why go</h2>
                <span>{place.category}</span>
              </div>
              <p className="detail-copy">{place.detail}</p>
            </section>

            {nearbyPeaks.length ? (
              <section className="peak-section">
                <div className="peak-section__head">
                  <h2>Summits nearby</h2>
                  <span>Within 25 km</span>
                </div>
                <div className="peak-list-rows">
                  {nearbyPeaks.map(({ peak, km }) => (
                    <Link
                      key={peak.slug}
                      to={`/peaks/${peak.slug}`}
                      className="peak-list-row"
                    >
                      <div className="peak-list-row__copy">
                        <strong>{peak.name}</strong>
                        <p>
                          {formatElevation(
                            peak.elevationM,
                            units,
                            peak.elevationFt,
                          )}{" "}
                          · {km.toFixed(1)} km away
                        </p>
                      </div>
                      <Icon name="arrow" size={16} />
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}

            {nearbyPlaces.length ? (
              <section className="peak-section">
                <div className="peak-section__head">
                  <h2>More places like this</h2>
                  <span>{categoryLabel(place.category)}</span>
                </div>
                <div className="peak-list-rows">
                  {nearbyPlaces.map(({ place: nearby, km }) => (
                    <Link
                      key={nearby.slug}
                      to={`/places/${nearby.slug}`}
                      className="peak-list-row place-list-row"
                    >
                      <div className="peak-list-row__copy">
                        <strong>{nearby.name}</strong>
                        <p>
                          {nearby.summary} · {km.toFixed(1)} km away
                        </p>
                      </div>
                      <Icon name="arrow" size={16} />
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          <aside className="peak-body__aside">
            <section className="peak-sources" aria-labelledby="place-sources-title">
              <p className="eyebrow">Sources</p>
              <h2 id="place-sources-title">Where this comes from</h2>
              <p>
                Place facts from{" "}
                <a href={place.sourceUrl} target="_blank" rel="noreferrer">
                  {place.sourceLabel}
                </a>
                . Coordinates from Wikidata (CC0). Checked{" "}
                {WHITE_MOUNTAINS_REGION.checked}. The summary and access note are
                Terrane copy, not text copied from the source.
              </p>
              <div className="peak-sources__links">
                <a href={place.sourceUrl} target="_blank" rel="noreferrer">
                  Place source <span aria-hidden="true">↗</span>
                </a>
                <a
                  href={`https://www.openstreetmap.org/#map=13/${place.lat}/${place.lon}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenStreetMap <span aria-hidden="true">↗</span>
                </a>
                <Link to={`/?region=${WHITE_MOUNTAINS_REGION.slug}`}>
                  White Mountains on the map{" "}
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
              <p className="peak-sources__note">
                Discovery pilot. Places are separate from the peak catalogue and
                do not affect list progress or your record.
              </p>
            </section>
          </aside>
        </div>
      </article>
    </div>
  );
}
