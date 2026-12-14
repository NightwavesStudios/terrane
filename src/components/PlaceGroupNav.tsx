import { Link } from "react-router-dom";
import { CAVE_COUNT } from "../lib/caving";
import { TRAIL_COUNT } from "../lib/biking";
import { SURF_BREAK_COUNT } from "../lib/surfing";

/**
 * The activity group switch on the places pages: Climbing, Caving, Cycling &
 * Riding or Water. It is a link, not state, so each group has its own URL and
 * its own tab counts. Every count comes from the built data.
 */
export default function PlaceGroupNav({
  active,
}: {
  active: "climbing" | "caving" | "biking" | "water";
}) {
  return (
    <nav className="place-styles" aria-label="Activity group">
      <span className="eyebrow">Activity</span>
      <Link
        to="/places"
        className={`type-tab${active === "climbing" ? " type-tab--active" : ""}`}
        aria-current={active === "climbing" ? "page" : undefined}
      >
        Climbing
      </Link>
      <Link
        to="/caving"
        className={`type-tab${active === "caving" ? " type-tab--active" : ""}`}
        aria-current={active === "caving" ? "page" : undefined}
      >
        Caving <small>{CAVE_COUNT}</small>
      </Link>
      <Link
        to="/cycling"
        className={`type-tab${active === "biking" ? " type-tab--active" : ""}`}
        aria-current={active === "biking" ? "page" : undefined}
      >
        Cycling &amp; Riding <small>{TRAIL_COUNT}</small>
      </Link>
      <Link
        to="/water"
        className={`type-tab${active === "water" ? " type-tab--active" : ""}`}
        aria-current={active === "water" ? "page" : undefined}
      >
        Water <small>{SURF_BREAK_COUNT}</small>
      </Link>
    </nav>
  );
}
