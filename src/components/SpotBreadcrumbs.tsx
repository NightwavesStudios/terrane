import { Link } from "react-router-dom";
import type { ClimbingSpot } from "../lib/climbingSpots";

/**
 * The source chain, root first. The country is a filter link rather than an
 * invented place page, because OpenBeta does not publish country records.
 */
export default function SpotBreadcrumbs({
  spot,
  trail,
}: {
  spot: ClimbingSpot;
  trail: ClimbingSpot[];
}) {
  return (
    <nav className="spot-breadcrumbs" aria-label="Breadcrumb">
      <Link to="/places?tab=spots">Climbing areas</Link>
      <span className="spot-breadcrumbs__part">
        <span className="spot-breadcrumbs__sep" aria-hidden="true">
          ›
        </span>
        <Link
          to={`/places?tab=spots&country=${encodeURIComponent(spot.country)}`}
          title={`Browse climbing areas in ${spot.country}`}
        >
          {spot.country}
        </Link>
      </span>
      {trail.map((ancestor) => (
        <span className="spot-breadcrumbs__part" key={ancestor.key}>
          <span className="spot-breadcrumbs__sep" aria-hidden="true">
            ›
          </span>
          <Link to={`/places/${ancestor.slug}`}>{ancestor.name}</Link>
        </span>
      ))}
      <span className="spot-breadcrumbs__part">
        <span className="spot-breadcrumbs__sep" aria-hidden="true">
          ›
        </span>
        <span aria-current="page">{spot.name}</span>
      </span>
    </nav>
  );
}
