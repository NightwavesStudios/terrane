import { Link } from "react-router-dom";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";

/**
 * A short statement of the catalogue's scope.
 *
 * The four totals are the four place groups the tabs list, so the sentence and
 * the tabs below it always add up to the same number. A peak page can be a
 * verified activity, an activity with only a source record or an identity
 * record; the split is named here instead of being hidden behind one count.
 */
export default function DoabilityBanner({ compact = false }: { compact?: boolean }) {
  return (
    <p className={`doability-banner${compact ? " doability-banner--compact" : ""}`}>
      <strong>Source-backed outdoor catalogue.</strong>{" "}
      {CATALOGUE_COUNTS.total.toLocaleString("en-US")} mapped places:{" "}
      {CATALOGUE_COUNTS.climbing.toLocaleString("en-US")} climbing places,{" "}
      {CATALOGUE_COUNTS.activity.toLocaleString("en-US")} activity places,{" "}
      {CATALOGUE_COUNTS.cave.toLocaleString("en-US")} caves and{" "}
      {CATALOGUE_COUNTS.peak.toLocaleString("en-US")} peaks (
      {CATALOGUE_COUNTS.peakVerified.toLocaleString("en-US")} verified peak
      activities,{" "}
      {CATALOGUE_COUNTS.peakSourceOnly.toLocaleString("en-US")} kept with a
      source record only and{" "}
      {CATALOGUE_COUNTS.peakIdentity.toLocaleString("en-US")} identity-only
      summit records).
      Access and conditions can change; check the source before you go.{" "}
      <Link to="/about/data">Read the collection notes</Link>.
    </p>
  );
}
