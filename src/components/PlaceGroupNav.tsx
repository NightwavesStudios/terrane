import { Link } from "react-router-dom";
import { CATALOGUE_COUNTS } from "../lib/catalogueCounts";
import { CAVE_COUNT } from "../lib/caving";
import { TRAIL_COUNT } from "../lib/biking";
import { SURF_BREAK_COUNT } from "../lib/surfing";

export type PlaceGroup = "climbing" | "caving" | "biking" | "water";

function count(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * The activity group switch on the places pages: Climbing, Caving, Mountain
 * Biking or Surfing. It is a link, not state, so each group has its own URL
 * and its own tab counts. Every count comes from the built data.
 *
 * `compact` is the same switch as one small row at the top of the map layers
 * panel, where the panel width is the limit.
 */
export default function PlaceGroupNav({
  active,
  compact = false,
}: {
  active: PlaceGroup;
  compact?: boolean;
}) {
  return (
    <nav
      className={`place-styles${compact ? " place-styles--compact" : ""}`}
      aria-label="Activity group"
    >
      <span className="eyebrow">Activity</span>
      <Link
        to="/places"
        className={`type-tab${active === "climbing" ? " type-tab--active" : ""}`}
        aria-current={active === "climbing" ? "page" : undefined}
      >
        Climbing <small>{count(CATALOGUE_COUNTS.climbing)}</small>
      </Link>
      <Link
        to="/caving"
        className={`type-tab${active === "caving" ? " type-tab--active" : ""}`}
        aria-current={active === "caving" ? "page" : undefined}
      >
        Caving <small>{count(CAVE_COUNT)}</small>
      </Link>
      <Link
        to="/cycling"
        className={`type-tab${active === "biking" ? " type-tab--active" : ""}`}
        aria-current={active === "biking" ? "page" : undefined}
      >
        Mountain Biking <small>{count(TRAIL_COUNT)}</small>
      </Link>
      <Link
        to="/water"
        className={`type-tab${active === "water" ? " type-tab--active" : ""}`}
        aria-current={active === "water" ? "page" : undefined}
      >
        Surfing <small>{count(SURF_BREAK_COUNT)}</small>
      </Link>
    </nav>
  );
}
