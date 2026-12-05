import { Link, NavLink, useLocation } from "react-router-dom";
import Icon, { type IconName } from "./Icon";
import Logo from "./Logo";
import UnitsToggle from "./UnitsToggle";
import { useRecord } from "../state/RecordContext";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

const items: NavItem[] = [
  { to: "/", label: "Explore", icon: "compass" },
  { to: "/places", label: "Places", icon: "pin" },
  { to: "/collections", label: "Saved", icon: "star" },
];

function linkClass({ isActive }: { isActive: boolean }) {
  return `nav-link${isActive ? " nav-link--active" : ""}`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return `${parts[0][0] ?? ""}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
}

export default function PrimaryNav() {
  const { profile } = useRecord();
  const { pathname } = useLocation();
  const accountHref = profile ? "/settings" : "/signin?mode=signin";
  const onSignIn = pathname === "/signin";
  const onCaves = pathname === "/caves" || pathname.startsWith("/caves/");
  const onPlacesSurface =
    onCaves ||
    pathname === "/climbing" ||
    pathname === "/summits" ||
    pathname === "/catalogue" ||
    pathname === "/areas" ||
    pathname.startsWith("/areas/") ||
    pathname === "/peaks" ||
    pathname.startsWith("/peaks/") ||
    pathname === "/activities" ||
    pathname.startsWith("/activities/");
  const showLogCta = !/^\/(log|signin|lists\/|peaks\/|places\/|caves(?:\/|$))/.test(
    pathname,
  );

  return (
    <>
      <header className="primary-header">
        <NavLink to="/" end className="brand" aria-label="Terrane home">
          <Logo className="brand__mark" />
          <span className="brand__name">Terrane</span>
        </NavLink>

        <nav className="primary-nav" aria-label="Primary">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                linkClass({
                  isActive: isActive || (item.to === "/places" && onPlacesSurface),
                })
              }
            >
              {item.label}
            </NavLink>
          ))}
          <Link to="/?search=1" className="nav-link nav-link--search">
            <Icon name="search" size={14} />
            <span>Search</span>
          </Link>
        </nav>

        <div className="header-actions">
          {!onSignIn ? <UnitsToggle /> : null}
          {!onSignIn ? (
            <NavLink
              to={accountHref}
              className="account-chip"
              aria-label={profile ? `Open ${profile.displayName}'s record settings` : "Sign in or create a record"}
            >
              <span className={`account-chip__avatar${profile ? "" : " account-chip__avatar--guest"}`}>
                {profile ? initials(profile.displayName) : <Icon name="user" size={16} />}
              </span>
              <span className="account-chip__name">{profile?.displayName ?? "Sign in"}</span>
            </NavLink>
          ) : null}
          {showLogCta ? (
            <NavLink to="/log" className="nav-cta">
              <Icon name="plus" size={15} />
              Log a climb
            </NavLink>
          ) : null}
        </div>
      </header>

      <nav className="mobile-nav" aria-label="Primary mobile">
        <NavLink to="/" end className={linkClass}>
          <Icon name="compass" size={20} />
          <span>Explore</span>
        </NavLink>
        <NavLink
          to="/places"
          className={({ isActive }) =>
            linkClass({ isActive: isActive || onPlacesSurface })
          }
        >
          <Icon name="pin" size={20} />
          <span>Places</span>
        </NavLink>
        <Link to="/?search=1" className="nav-link nav-link--search-mobile">
          <Icon name="search" size={20} />
          <span>Search</span>
        </Link>
        <NavLink
          to="/log"
          className={({ isActive }) => `${linkClass({ isActive })} nav-link--log`}
        >
          <span className="mobile-log-mark">
            <Icon name="plus" size={18} />
          </span>
          <span>Log</span>
        </NavLink>
        <NavLink to="/collections" className={linkClass}>
          <Icon name="star" size={20} />
          <span>Saved</span>
        </NavLink>
      </nav>
    </>
  );
}
