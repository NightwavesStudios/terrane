import { useEffect, useMemo, useState } from "react";
import EmptyState from "./EmptyState";
import PeakTable from "./PeakTable";
import SearchField from "./SearchField";
import {
  LISTS,
  PEAK_RECORDS,
  listShortName,
  peakEvidenceTier,
  peakListLabel,
} from "../data/catalogue";
import {
  PEAK_ACTIVITY_OPTIONS,
  peakActivityId,
  peakActivityLabel,
} from "../lib/peakActivity";
import { useRecord } from "../state/RecordContext";

const PAGE_SIZE = 120;
const peakLists = LISTS.filter((list) => list.subject === "peak");
const listFilters = peakLists.map((list) => ({
  id: list.id,
  label: listShortName(list),
}));
const TIER_ORDER = { verified: 0, source: 1, identity: 2 } as const;

/** The summit layer, shown as a tab of the combined places catalogue. */
export default function SummitCatalogue() {
  const { units } = useRecord();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [activity, setActivity] = useState("all");
  const [sort, setSort] = useState("elevation");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const activityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const option of PEAK_ACTIVITY_OPTIONS) counts[option.id] = 0;
    for (const peak of PEAK_RECORDS) {
      const id = peakActivityId(peak);
      if (id) counts[id] += 1;
    }
    return counts;
  }, []);

  const peaks = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = PEAK_RECORDS.filter((peak) => {
      const matches =
        !term ||
        peak.name.toLowerCase().includes(term) ||
        (peak.range ?? "").toLowerCase().includes(term) ||
        (peak.location ?? "").toLowerCase().includes(term) ||
        peakActivityLabel(peakActivityId(peak)).toLowerCase().includes(term) ||
        peakListLabel(peak).toLowerCase().includes(term);
      if (!matches) return false;
      const listFilter = listFilters.find((item) => item.id === filter);
      if (listFilter) return peak.listIds?.includes(listFilter.id);
      if (activity !== "all") return peakActivityId(peak) === activity;
      return true;
    });

    return [...filtered].sort((a, b) => {
      /* A checked summit ranks above a source-only one, and an identity record
         ranks last. The chosen sort decides inside each evidence tier. */
      const tier =
        TIER_ORDER[peakEvidenceTier(a)] - TIER_ORDER[peakEvidenceTier(b)];
      if (tier) return tier;
      if (sort === "name") return a.name.localeCompare(b.name);
      return (
        (b.elevationFt ?? b.elevationM * 3.28084) -
        (a.elevationFt ?? a.elevationM * 3.28084)
      );
    });
  }, [query, filter, activity, sort]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, filter, activity, sort]);

  const tierCounts = useMemo(() => {
    const counts = { verified: 0, source: 0, identity: 0 };
    for (const peak of PEAK_RECORDS) counts[peakEvidenceTier(peak)] += 1;
    return counts;
  }, []);

  return (
    <>
      <section
        className="catalog-toolbar"
        aria-label="Catalogue discovery controls"
      >
        <SearchField
          label="Search the peaks"
          placeholder="Search a peak, range, list or activity"
          onChange={setQuery}
          onSubmit={setQuery}
        />

        <label className="select-field">
          <span>Filter</span>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">All peaks</option>
            <optgroup label="Publisher lists">
              {listFilters.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <label className="select-field">
          <span>Activity</span>
          <select
            value={activity}
            onChange={(event) => setActivity(event.target.value)}
          >
            <option value="all">Any activity</option>
            {PEAK_ACTIVITY_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label} ({activityCounts[option.id]})
              </option>
            ))}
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
          {peaks.length === 1 ? "peak" : "peaks"}
        </span>
        <span>
          {PEAK_RECORDS.length.toLocaleString("en-US")} published ·{" "}
          {tierCounts.verified.toLocaleString("en-US")} verified ·{" "}
          {tierCounts.source.toLocaleString("en-US")} source only ·{" "}
          {tierCounts.identity.toLocaleString("en-US")} identity records
        </span>
      </div>

      {peaks.length ? (
        <>
          <PeakTable peaks={peaks.slice(0, visible)} units={units} />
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
          eyebrow="No matching peaks"
          title="No peak matches that filter."
          description="Try another name, clear the search, or show the full catalogue."
        >
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setQuery("");
              setFilter("all");
              setActivity("all");
            }}
          >
            Show all {PEAK_RECORDS.length.toLocaleString("en-US")} peaks{" "}
            <span aria-hidden="true">→</span>
          </button>
        </EmptyState>
      )}

    </>
  );
}
