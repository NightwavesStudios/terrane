import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import FilterChips from "../components/FilterChips";
import PageHeader from "../components/PageHeader";
import PeakTable from "../components/PeakTable";
import SearchField from "../components/SearchField";
import {
  CATALOGUE,
  LISTS,
  PEAKS,
  listShortName,
  peakListLabel,
} from "../data/catalogue";
import { objectiveKindLabel } from "../lib/disciplines";
import { useRecord } from "../state/RecordContext";
import type { ObjectiveKind } from "../types/catalogue";

const peakLists = LISTS.filter((list) => list.subject === "peak");
const listFilters = peakLists.map((list) => ({ id: list.id, label: listShortName(list) }));
const filters = ["All peaks", ...listFilters.map((item) => item.label), "Climbed", "Remaining"];

export default function CataloguePage() {
  const { completedSlugs, profile, units } = useRecord();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All peaks");
  const [sort, setSort] = useState("elevation");

  /* A type tab is a count of sourced objectives, not a promise. Empty kinds are
     never rendered, so the catalogue cannot claim a discipline it cannot show. */
  const types = useMemo(() => {
    const counts = new Map<ObjectiveKind, number>();
    for (const objective of CATALOGUE.objectives) {
      if (objective.kind !== "summit") continue;
      counts.set(objective.kind, (counts.get(objective.kind) ?? 0) + 1);
    }
    return [...counts.entries()].map(([kind, count]) => ({ kind, count }));
  }, []);

  const peaks = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = PEAKS.filter((peak) => {
      const matches =
        !term ||
        peak.name.toLowerCase().includes(term) ||
        (peak.range ?? "").toLowerCase().includes(term) ||
        peakListLabel(peak).toLowerCase().includes(term);
      if (!matches) return false;
      const listFilter = listFilters.find((item) => item.label === filter);
      if (listFilter) return peak.listIds?.includes(listFilter.id);
      if (filter === "Climbed") return completedSlugs.has(peak.slug);
      if (filter === "Remaining") return !completedSlugs.has(peak.slug);
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      return (b.elevationFt ?? b.elevationM * 3.28084) - (a.elevationFt ?? a.elevationM * 3.28084);
    });
  }, [query, filter, sort, completedSlugs]);

  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Catalogue"
        title={
          <>
            Every sourced <span className="display-italic">objective.</span>
          </>
        }
        description={`${PEAKS.length} unique peaks across ${peakLists.length} complete peak lists. Search by name, range or list.`}
      />

      <section className="catalogue-kinds" aria-label="Catalogue types">
        <div className="catalogue-kinds__row">
          <span className="eyebrow">Types</span>
          {types.map((type) => (
            <span className="type-tab type-tab--active" key={type.kind}>
              {objectiveKindLabel(type.kind)}
              <small>{type.count.toLocaleString("en-US")}</small>
            </span>
          ))}
        </div>
        <p className="catalogue-kinds__note">
          This page is the summit catalogue. Rock routes are published through
          curated lists, not as an exhaustive area inventory; bouldering, ice
          and mixed, scrambling and caving enter when each objective can cite a
          published source.{" "}
          <Link to="/about/data">Data and sources</Link>.
        </p>
      </section>

      <section className="catalog-toolbar" aria-label="Catalogue discovery controls">
        <SearchField
          label="Search the catalogue"
          placeholder="Search a peak, range or list"
          hint="Try “Munros” or “Presidential.”"
          onChange={setQuery}
          onSubmit={setQuery}
        />

        <label className="select-field">
          <span>Sort</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="elevation">Elevation</option>
            <option value="name">Name</option>
          </select>
        </label>
      </section>

      <FilterChips
        label="Filter peaks"
        items={filters}
        active={filter}
        onSelect={setFilter}
      />

      <div className="results-meta">
        <span>
          {peaks.length} {peaks.length === 1 ? "peak" : "peaks"}
        </span>
        <span>{profile ? "Your record is private" : "Sign in to keep a record"}</span>
      </div>

      {peaks.length ? (
        <PeakTable
          peaks={peaks}
          completed={completedSlugs}
          units={units}
        />
      ) : (
        <EmptyState
          eyebrow="No matching peaks"
          title="No summit matches that filter."
          description="Try another name, clear the search, or show the full catalogue."
        >
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setQuery("");
              setFilter("All peaks");
            }}
          >
            Show all {PEAKS.length} <span aria-hidden="true">→</span>
          </button>
        </EmptyState>
      )}

      <p className="page-footnote">
        Sources are linked from every peak page. <Link to="/about/data">Data and sources</Link>.
      </p>
    </div>
  );
}
