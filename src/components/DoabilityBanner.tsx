import { Link } from "react-router-dom";
import {
  CATALOGUE_COUNTS,
  CLIMBING_LAYER_COUNTS,
} from "../lib/catalogueCounts";

/**
 * A short statement of the catalogue's scope.
 *
 * Every figure comes from the generated counts, so the sentence cannot keep a
 * number the map no longer draws. The crag figure is named apart from the
 * ferrata and alpine layers, because the country filter counts crags only.
 */
export default function DoabilityBanner({
  compact = false,
}: {
  compact?: boolean;
}) {
  const number = (value: number) => value.toLocaleString("en-US");
  return (
    <p className={`doability-banner${compact ? " doability-banner--compact" : ""}`}>
      <strong>Source-backed climbing catalogue.</strong>{" "}
      {number(CATALOGUE_COUNTS.climbing)} places on the map:{" "}
      {number(CLIMBING_LAYER_COUNTS.mapPoints)} crags,{" "}
      {number(CLIMBING_LAYER_COUNTS.ferrata)} via ferrata routes and{" "}
      {number(CLIMBING_LAYER_COUNTS.alpine)} alpine objectives. Check the source
      before you go. <Link to="/about/data">Data and sources</Link>.
    </p>
  );
}
