import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import PageMetaTags from "./PageMetaTags";
import PrimaryNav from "./PrimaryNav";
import SyncBanner from "./SyncBanner";
import { FIXED_PRIVATE_PATHS, fixedPageMeta } from "../lib/siteMeta";

const PRIVATE_PATHS = new Set<string>(FIXED_PRIVATE_PATHS);

export default function AppShell() {
  const location = useLocation();
  const isExplore = location.pathname === "/";

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  /* Account, saved-list and moderation pages are never indexed. Their titles
     live here, so a private page cannot ship without one. A public page sets
     its own title from the record it shows. */
  const privateMeta = PRIVATE_PATHS.has(location.pathname)
    ? fixedPageMeta(location.pathname)
    : null;

  return (
    <div className={`app-shell${isExplore ? " app-shell--explore" : ""}`}>
      {privateMeta ? <PageMetaTags meta={privateMeta} /> : null}
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <PrimaryNav />
      <SyncBanner />
      <main id="main" className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
