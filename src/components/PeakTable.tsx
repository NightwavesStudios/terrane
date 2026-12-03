import { Link } from "react-router-dom";
import { peakContextLabel } from "../data/catalogue";
import { ascentStyleLabel } from "../lib/ascent";
import { formatDistance, formatElevation, type Units } from "../lib/format";
import { distanceKm } from "../lib/geo";
import { useUserLocation } from "../state/LocationContext";
import type { Peak } from "../types/geography";
import Icon from "./Icon";

interface Props {
  peaks: Peak[];
  completed: Set<string>;
  units: Units;
  limit?: number;
  label?: string;
}

export default function PeakTable({ peaks, completed, units, limit, label = "Peak list" }: Props) {
  const { location } = useUserLocation();
  const rows = limit ? peaks.slice(0, limit) : peaks;

  return (
    <div className="peak-table" role="table" aria-label={label}>
      <div className="peak-table__head" role="row">
        <span role="columnheader">#</span>
        <span role="columnheader">Peak</span>
        <span role="columnheader">Range</span>
        <span role="columnheader">Elevation</span>
        <span role="columnheader">Record</span>
      </div>
      {rows.map((peak, index) => {
        const climbed = completed.has(peak.slug);
        const away =
          location &&
          typeof peak.lat === "number" &&
          typeof peak.lon === "number"
            ? formatDistance(
                distanceKm(location.lat, location.lon, peak.lat, peak.lon),
                units,
              )
            : null;
        return (
          <Link
            key={peak.slug}
            to={`/peaks/${peak.slug}`}
            className={`peak-row${climbed ? " peak-row--climbed" : ""}`}
            role="row"
          >
            <span className="peak-row__rank" role="cell">
              {peak.rank ?? index + 1}
            </span>
            <span className="peak-row__name" role="cell">
              {peak.name}
              <small>
                {[
                  ascentStyleLabel(peak.ascent),
                  peakContextLabel(peak),
                  away ? `${away} away` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <span className="peak-row__range" role="cell">
              {peak.range ?? "Unknown range"}
            </span>
            <span className="peak-row__elevation" role="cell">
              {formatElevation(peak.elevationM, units, peak.elevationFt)}
            </span>
            <span
              className={`peak-row__status${climbed ? " is-climbed" : ""}`}
              role="cell"
              aria-label={climbed ? "Climbed" : "Not climbed"}
            >
              {climbed ? (
                <>
                  <Icon name="check" size={14} />
                  <span>Climbed</span>
                </>
              ) : (
                <span className="peak-row__empty" aria-hidden="true">
                  —
                </span>
              )}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
