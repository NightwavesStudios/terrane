import { Link } from "react-router-dom";
import {
  peakContextLabel,
  peakEvidenceTier,
  type PeakEvidenceTier,
} from "../data/catalogue";
import { peakActivityId, peakActivityLabel } from "../lib/peakActivity";
import { formatDistance, formatElevation, type Units } from "../lib/format";
import { distanceKm } from "../lib/geo";
import { useUserLocation } from "../state/LocationContext";
import type { Peak } from "../types/geography";

interface Props {
  peaks: Peak[];
  units: Units;
  limit?: number;
  label?: string;
}

const EVIDENCE_LABELS: Record<PeakEvidenceTier, string> = {
  verified: "Verified source",
  source: "Source only",
  identity: "Identity record",
};

export default function PeakTable({ peaks, units, limit, label = "Peak list" }: Props) {
  const { location } = useUserLocation();
  const rows = limit ? peaks.slice(0, limit) : peaks;

  return (
    <div className="peak-table" role="table" aria-label={label}>
      <div className="peak-table__head" role="row">
        <span role="columnheader">#</span>
        <span role="columnheader">Peak</span>
        <span role="columnheader">Range</span>
        <span role="columnheader">Elevation</span>
      </div>
      {rows.map((peak, index) => {
        const away =
          location &&
          typeof peak.lat === "number" &&
          typeof peak.lon === "number"
            ? formatDistance(
                distanceKm(location.lat, location.lon, peak.lat, peak.lon),
                units,
              )
            : null;
        const tier = peakEvidenceTier(peak);
        return (
          <Link
            key={peak.slug}
            to={`/peaks/${peak.slug}`}
            className="peak-row"
            role="row"
          >
            {/* The row number is the number of the row shown, never a source
                rank: a filtered table must not read 1, 3, 4, 6. */}
            <span className="peak-row__rank" role="cell">
              {index + 1}
            </span>
            <span className="peak-row__name" role="cell">
              {peak.name}{" "}
              {tier === "verified" ? null : (
                <span className="poi-badge poi-badge--quiet">
                  {EVIDENCE_LABELS[tier]}
                </span>
              )}{" "}
              <small>
                {[
                  peakActivityLabel(peakActivityId(peak)) ||
                    "Activity not recorded",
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
          </Link>
        );
      })}
    </div>
  );
}
