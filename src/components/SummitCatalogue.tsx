import { useEffect, useMemo, useState } from "react";
import EmptyState from "./EmptyState";
import PeakTable from "./PeakTable";
import SearchField from "./SearchField";
import { LISTS, PEAKS, listShortName, peakListLabel } from "../data/catalogue";
import { GATE_COUNTS } from "../lib/gateCounts";
import { isDoabilityVerified } from "../lib/doabilityStatus";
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
  const { units } = useRecord();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [ascent, setAscent] = useState("all");
  const [doability, setDoability] = useState<"verified" | "source" | "all">(
    "verified",
  );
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
      if (doability === "verified" && !isDoabilityVerified("peak", peak.slug)) {
        continue;
      }
      if (doability === "source" && isDoabilityVerified("peak", peak.slug)) {
        continue;
      }
      counts[peak.ascent ?? "unclassified"] += 1;
    }
    return counts;
  }, [doability]);

  const peaks = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = PEAKS.filter((peak) => {
      if (doability === "verified" && !isDoabilityVerified("peak", peak.slug)) {
        return false;
      }
      if (doability === "source" && isDoabilityVerified("peak", peak.slug)) {
        return false;
      }
      const matches =
        !term ||
        peak.name.toLowerCase().includes(term) ||
        (peak.range ?? "").toLowerCase().includes(term) ||
        (peak.location ?? "").toLowerCase().includes(term) ||
        ascentStyleLabel(peak.ascent).toLowerCase().includes(term) ||
        peakListLabel(peak).toLowerCase().includes(term);
      if (!matches) return false;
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
  }, [query, filter, ascent, sort, doability]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [query, filter, ascent, sort, doability]);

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
          <span>Verification</span>
          <select
            value={doability}
            onChange={(event) =>
              setDoability(
                event.target.value as "verified" | "source" | "all",
              )
            }
          >
            <option value="verified">
              Doability verified ({GATE_COUNTS.peak.verified})
            </option>
            <option value="source">
              Source-only, not verified (
              {PEAKS.length - GATE_COUNTS.peak.verified})
            </option>
            <option value="all">All source-admitted ({PEAKS.length})</option>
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
        <span>
          {GATE_COUNTS.peak.verified.toLocaleString("en-US")} doability-verified
          · {PEAKS.length.toLocaleString("en-US")} source-admitted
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
              setDoability("verified");
            }}
          >
            Show all {GATE_COUNTS.peak.verified} verified{" "}
            <span aria-hidden="true">→</span>
          </button>
        </EmptyState>
      )}

    </>
  );
}
