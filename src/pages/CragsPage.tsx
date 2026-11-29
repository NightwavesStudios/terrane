import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import FilterChips from "../components/FilterChips";
import PageHeader from "../components/PageHeader";
import SearchField from "../components/SearchField";
import { PLACES } from "../data/catalogue";
import {
  disciplineLabel,
  placeClimbCount,
  placeGroup,
  placeKindLabel,
} from "../lib/places";

const groups = [
  "All places",
  ...new Set(PLACES.map((place) => placeGroup(place))),
];
const kinds = [
  "All types",
  ...new Set(PLACES.map((place) => placeKindLabel(place.kind))),
];

export default function CragsPage() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All places");
  const [kind, setKind] = useState("All types");

  const places = useMemo(() => {
    const term = query.trim().toLowerCase();
    return PLACES.filter((place) => {
      const searchable = [
        place.name,
        place.summary,
        place.region,
        placeGroup(place),
        ...place.disciplines.map(disciplineLabel),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const matchesQuery = !term || searchable.includes(term);
      const matchesGroup = group === "All places" || placeGroup(place) === group;
      const matchesKind =
        kind === "All types" || placeKindLabel(place.kind) === kind;
      return matchesQuery && matchesGroup && matchesKind;
    });
  }, [query, group, kind]);

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Crag index"
        title={
          <>
            Every <span className="display-italic">crag.</span>
          </>
        }
        description="Sourced crags, boulder areas and climbing regions. Each record links to the open data it came from; none of these are peak-list members."
        actions={
          <Link to="/" className="button button--quiet">
            View the globe
          </Link>
        }
      />

      <div className="catalog-toolbar">
        <SearchField
          label="Search crags and places"
          placeholder="Search a crag, area or discipline"
          onChange={setQuery}
        />
        <span className="catalog-count">
          {places.length} of {PLACES.length} places
        </span>
      </div>

      <FilterChips
        label="Destination"
        items={groups}
        active={group}
        onSelect={setGroup}
      />
      <FilterChips label="Type" items={kinds} active={kind} onSelect={setKind} />

      {places.length ? (
        <div className="crag-grid">
          {places.map((place) => {
            const climbs = placeClimbCount(place);
            return (
              <Link
                to={`/places/${place.slug}`}
                className="crag-card"
                key={place.slug}
              >
                <span className="crag-card__top">
                  <span className="eyebrow">{placeKindLabel(place.kind)}</span>
                  <small>{placeGroup(place)}</small>
                </span>
                <h2>{place.name}</h2>
                <p>{place.summary}</p>
                <span className="crag-card__meta">
                  {climbs !== undefined
                    ? `${climbs.toLocaleString("en-US")} recorded climbs`
                    : place.region}
                  {place.disciplines.length
                    ? ` · ${place.disciplines.map(disciplineLabel).join(" · ")}`
                    : ""}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="compass"
          eyebrow="Crag index"
          title="No crag matches that search."
          description="Try a different name, destination, type or discipline."
        />
      )}
    </div>
  );
}
