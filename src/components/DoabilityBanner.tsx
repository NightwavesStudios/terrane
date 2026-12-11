import { Link } from "react-router-dom";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";

/**
 * A short statement of the catalogue's scope.
 *
 * The total is the climbing layers the globe draws, so the sentence and the
 * counts beside the filters always add up to the same number.
 */
export default function DoabilityBanner({ compact = false }: { compact?: boolean }) {
  return (
    <p className={`doability-banner${compact ? " doability-banner--compact" : ""}`}>
      <strong>Source-backed climbing catalogue.</strong>{" "}
      {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing places on the
      globe: crag points, via ferrata routes and alpine objectives. Access and
      conditions can change; check the source before you go.{" "}
      <Link to="/about/data">Read the collection notes</Link>.
    </p>
  );
}
