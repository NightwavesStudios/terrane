import { Link } from "react-router-dom";
import { CAVE_COUNT } from "../lib/caving";

/**
 * The activity group switch on the places pages: Climbing or Caving. It is a
 * link, not state, so each group has its own URL and its own tab counts.
 */
export default function PlaceGroupNav({ active }: { active: "climbing" | "caving" }) {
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
    </nav>
  );
}
