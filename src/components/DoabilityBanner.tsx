import { Link } from "react-router-dom";
import verification from "../../public/data/verification.json";

/**
 * A visible, honest statement that every visitor-facing layer is gated by the
 * weekly doability run. The manifest is compiled into this bundle, so the
 * counts and the summit gate cannot disagree with each other.
 */
export default function DoabilityBanner({ compact = false }: { compact?: boolean }) {
  const counts = verification.counts;

  return (
    <p className={`doability-banner${compact ? " doability-banner--compact" : ""}`}>
      <strong>Doability-verified only.</strong>{" "}
      {counts.activity.verified.toLocaleString("en-US")} activity places,{" "}
      {counts.climbing.verified.toLocaleString("en-US")} climbing areas,{" "}
      {counts.cave.verified.toLocaleString("en-US")} caves and{" "}
      {counts.peak.verified.toLocaleString("en-US")} summits passed a live exact
      source check; the map, search, lists and detail pages show only those.
      Wikipedia, Wikidata and OpenStreetMap identity records are not enough on
      their own.{" "}
      <Link to="/about/data#doability">Read the definition and failure reasons</Link>.
    </p>
  );
}
