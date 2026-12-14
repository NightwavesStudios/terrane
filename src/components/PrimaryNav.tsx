import { Link, NavLink, useLocation } from "react-router-dom";
import Icon, { type IconName } from "./Icon";
import Logo from "./Logo";
import UnitsToggle from "./UnitsToggle";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

/* Experiences has no published content yet, so it stays off the main nav
   until it does. Its route and its page still work when linked directly. */
const items: NavItem[] = [
  { to: "/", label: "Explore", icon: "compass" },
  { to: "/places", label: "Places", icon: "pin" },
  { to: "/saved", label: "Saved", icon: "star" },
];

function linkClass({ isActive }: { isActive: boolean }) {
  return `nav-link${isActive ? " nav-link--active" : ""}`;
}

export default function PrimaryNav() {
  const { pathname } = useLocation();
  const onPlacesSurface =
    pathname === "/climbing" ||
    pathname === "/places" ||
    pathname.startsWith("/places/") ||
    pathname.startsWith("/ferrata/") ||
    pathname.startsWith("/alpine/");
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
          <UnitsToggle />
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
        <NavLink to="/saved" className={linkClass}>
          <Icon name="star" size={20} />
          <span>Saved</span>
        </NavLink>
      </nav>
    </>
  );
}
