import { useEffect, useMemo, useState } from "react";
import EmptyState from "./EmptyState";
import PeakTable from "./PeakTable";
import SearchField from "./SearchField";
import { LISTS, PEAKS, listShortName, peakListLabel } from "../data/catalogue";
import { ASCENT_STYLES, ascentStyleLabel } from "../lib/ascent";
import { useRecord } from "../state/RecordContext";

const PAGE_SIZE = 120;
const peakLists = LISTS.filter((list) => list.subject === "peak");
const listFilters = peakLists.map((list) => ({
  id: list.id,
  label: listShortName(list),
}));

/** The sourced summit layer, shown as a tab of the combined places catalogue. */
export default function SummitCatalogue() {
  const { completedSlugs, profile, units } = useRecord();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [ascent, setAscent] = useState("all");
  const [sort, setSort] = useState("elevation");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const ascentCounts = useMemo(() => {
    const counts: Record<string, number> = {
      hike: 0,
      scramble: 0,
      mountaineering: 0,
      unclassified: 0,
    };
    for (const peak of PEAKS) {
      counts[peak.ascent ?? "unclassified"] += 1;
    }
    return counts;
  }, []);

  const peaks = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = PEAKS.filter((peak) => {
      const matches =
        !term ||
        peak.name.toLowerCase().includes(term) ||
        (peak.range ?? "").toLowerCase().includes(term) ||
        (peak.location ?? "").toLowerCase().includes(term) ||
        ascentStyleLabel(peak.ascent).toLowerCase().includes(term) ||
        peakListLabel(peak).toLowerCase().includes(term);
      if (!matches) return false;
      if (filter === "climbed") return completedSlugs.has(peak.slug);
      if (filter === "remaining") return !completedSlugs.has(peak.slug);
      const listFilter = listFilters.find((item) => item.id === filter);
      if (listFilter) return peak.listIds?.includes(listFilter.id);
      if (ascent === "unclassified") return !peak.ascent;
      if (ascent !== "all") return peak.ascent === ascent;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      return (
        (b.elevationFt ?? b.elevationM * 3.28084) -
        (a.elevationFt ?? a.elevationM * 3.28084)
      );
    });
  }, [query, filter, ascent, sort, completedSlugs]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, filter, ascent, sort]);

  return (
    <>
      <section
        className="catalog-toolbar"
        aria-label="Catalogue discovery controls"
      >
        <SearchField
          label="Search the summits"
          placeholder="Search a summit, range or list"
          onChange={setQuery}
          onSubmit={setQuery}
        />

        <label className="select-field">
          <span>Filter</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">All summits</option>
            <optgroup label="Publisher lists">
              {listFilters.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Your record">
              <option value="climbed">Climbed</option>
              <option value="remaining">Remaining</option>
            </optgroup>
          </select>
        </label>

        <label className="select-field">
          <span>Ascent</span>
          <select
            value={ascent}
            onChange={(event) => setAscent(event.target.value)}
          >
            <option value="all">Any ascent</option>
            {ASCENT_STYLES.map((style) => (
              <option key={style.id} value={style.id}>
                {style.label} ({ascentCounts[style.id]})
              </option>
            ))}
            <option value="unclassified">
              Not recorded ({ascentCounts.unclassified})
            </option>
          </select>
        </label>

        <label className="select-field">
          <span>Sort</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="elevation">Elevation</option>
            <option value="name">Name</option>
          </select>
        </label>
      </section>

      <div className="results-meta">
        <span>
          Showing {Math.min(visible, peaks.length).toLocaleString("en-US")} of{" "}
          {peaks.length.toLocaleString("en-US")}{" "}
          {peaks.length === 1 ? "summit" : "summits"}
        </span>
        <span>{profile ? "Your record is private" : "Sign in to keep a record"}</span>
      </div>

      {peaks.length ? (
        <>
          <PeakTable
            peaks={peaks.slice(0, visible)}
            completed={completedSlugs}
            units={units}
          />
          {peaks.length > visible ? (
            <div className="form-actions">
              <button
                type="button"
                className="button"
                onClick={() => setVisible((current) => current + PAGE_SIZE)}
              >
                Show {Math.min(PAGE_SIZE, peaks.length - visible)} more
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState
          eyebrow="No matching summits"
          title="No summit matches that filter."
          description="Try another name, clear the search, or show the full catalogue."
        >
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setQuery("");
              setFilter("all");
              setAscent("all");
            }}
          >
            Show all {PEAKS.length} <span aria-hidden="true">→</span>
          </button>
        </EmptyState>
      )}

    </>
  );
}
