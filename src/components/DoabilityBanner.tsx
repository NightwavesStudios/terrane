import { Link } from "react-router-dom";
import verification from "../../public/data/verification.json";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";

/**
 * A visible, honest statement of what the catalogue contains and what the live
 * doability check covers. The source catalogue is no longer hidden; the check
 * remains a verified badge rather than a visibility gate.
 */
export default function DoabilityBanner({ compact = false }: { compact?: boolean }) {
  const counts = verification.counts;

  return (
    <p className={`doability-banner${compact ? " doability-banner--compact" : ""}`}>
      <strong>Source-admitted catalogue.</strong>{" "}
      {CATALOGUE_COUNTS.total.toLocaleString("en-US")} mapped places:{" "}
      {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing areas,{" "}
      {CATALOGUE_COUNTS.activity.toLocaleString("en-US")} activity places,{" "}
      {CATALOGUE_COUNTS.cave.toLocaleString("en-US")} caves and{" "}
      {CATALOGUE_COUNTS.peak.toLocaleString("en-US")} summits.{" "}
      {counts.totals.verified.toLocaleString("en-US")} have a live exact
      doability source ({counts.activity.verified.toLocaleString("en-US")}{" "}
      activities, {counts.climbing.verified.toLocaleString("en-US")} climbing
      areas, {counts.cave.verified.toLocaleString("en-US")} caves and{" "}
      {counts.peak.verified.toLocaleString("en-US")} summits) and are labelled
      verified. The rest are labelled with their source evidence; no record is
      called doability-verified without that check.{" "}
      <Link to="/about/data#doability">Read the definition and failure reasons</Link>.
    </p>
  );
}
