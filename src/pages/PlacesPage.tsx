import { Link, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import PageHeader from "../components/PageHeader";
import {
  DISCOVERY_FAMILIES,
  DISCOVERY_KIND_META,
  WHITE_MOUNTAINS_PLACES,
  WHITE_MOUNTAINS_REGION,
  categoryLabel,
  kindCounts,
  kindLabel,
  placeKind,
  placesInFamily,
} from "../data/whiteMountains";
import type {
  DiscoveryFamilyId,
  DiscoveryPlace,
} from "../types/discovery";

type FamilyTab = DiscoveryFamilyId | "all";

/** "29 places", "3 routes", "15 areas"; a mixed list stays "records". */
function countLabel(places: DiscoveryPlace[]): string {
  const [kind, ...others] = [...new Set(places.map(placeKind))];
  if (!kind || others.length) {
    return places.length === 1 ? "record" : "records";
  }
  const noun = DISCOVERY_KIND_META[kind].label.toLowerCase();
  return places.length === 1 ? noun : `${noun}s`;
}

export default function PlacesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("kind");
  const active =
    DISCOVERY_FAMILIES.find((family) => family.id === requested) ?? null;
  const places = active ? placesInFamily(active.id) : WHITE_MOUNTAINS_PLACES;
  const counts = kindCounts();

  function select(tab: FamilyTab) {
    setSearchParams(tab === "all" ? {} : { kind: tab }, { replace: true });
  }

  return (
    <div className="content-page places-page">
      <PageHeader
        eyebrow="Places / White Mountains"
        title={
          <>
            Beyond the <span className="display-italic">summits.</span>
          </>
        }
        description={`${WHITE_MOUNTAINS_PLACES.length} sourced records in the White Mountains: ${counts.poi} places, ${counts.route} routes and ${counts.area} areas. Separate from the peak catalogue and your record.`}
        aside={
          <Link
            to={
              active
                ? `/?family=${active.id}`
                : `/?region=${WHITE_MOUNTAINS_REGION.slug}`
            }
            className="button"
            aria-label={
              active
                ? `Focus the ${active.label} places on the map`
                : "Focus the White Mountains on the map"
            }
          >
            <Icon name="compass" size={16} />{" "}
            {active ? "Focus on the map" : "The region on the map"}
          </Link>
        }
      />

      <div className="place-tabs" role="group" aria-label="Place families">
        <button
          type="button"
          className={`place-tab${active ? "" : " is-active"}`}
          aria-pressed={!active}
          onClick={() => select("all")}
        >
          All <span>{WHITE_MOUNTAINS_PLACES.length}</span>
        </button>
        {DISCOVERY_FAMILIES.map((family) => {
          const count = placesInFamily(family.id).length;
          const isActive = active?.id === family.id;
          return (
            <button
              key={family.id}
              type="button"
              className={`place-tab${isActive ? " is-active" : ""}`}
              aria-pressed={isActive}
              onClick={() => select(family.id)}
            >
              {family.label} <span>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="results-meta">
        <span>
          {places.length} {countLabel(places)}
        </span>
        <span>
          {active
            ? active.summary
            : `${counts.poi} places · ${counts.route} routes · ${counts.area} areas`}
        </span>
      </div>

      <div className="places-grid">
        {places.map((place) => (
          <article className="place-card" key={place.slug}>
            <p className="place-card__meta">
              {categoryLabel(place.category)} · {kindLabel(placeKind(place))}
            </p>
            <h2>
              <Link to={`/places/${place.slug}`}>{place.name}</Link>
            </h2>
            <p className="place-card__summary">{place.summary}</p>
            <p className="place-card__access">{place.access}</p>
            <div className="place-card__actions">
              <Link to={`/?place=${place.slug}`} className="place-card__map">
                <Icon name="pin" size={14} /> See on map
              </Link>
            </div>
          </article>
        ))}
      </div>

      <p className="page-footnote">
        Every record is marked Place, Route or Area, so a range is never read as
        a pin, and each carries coordinates, access notes and a source.{" "}
        <Link to="/about/data">Data and sources</Link>.
      </p>
    </div>
  );
}
