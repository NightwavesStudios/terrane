import { Link } from "react-router-dom";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";

/**
 * A short statement of the catalogue's scope.
 *
 * There is no visible verified/source-only split: every record shown has a
 * positive, recorded doability verdict. Access and conditions can still change,
 * so the data page keeps the collection notes.
 */
export default function DoabilityBanner({ compact = false }: { compact?: boolean }) {
  return (
    <p className={`doability-banner${compact ? " doability-banner--compact" : ""}`}>
      <strong>Source-backed outdoor catalogue.</strong>{" "}
      {CATALOGUE_COUNTS.total.toLocaleString("en-US")} mapped places:{" "}
      {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing areas,{" "}
      {CATALOGUE_COUNTS.activity.toLocaleString("en-US")} activity places,{" "}
      {CATALOGUE_COUNTS.cave.toLocaleString("en-US")} caves and{" "}
      {CATALOGUE_COUNTS.peak.toLocaleString("en-US")} peak activities. Access,
      permits and conditions can change; check the source before you go.{" "}
      <Link to="/about/data">Read the collection notes</Link>.
    </p>
  );
}
