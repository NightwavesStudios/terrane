import { lazy, Suspense } from "react";
import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import PlaceGroupNav from "../components/PlaceGroupNav";
import { OFFICIAL_TRAIL_COUNT, TRAIL_COUNT } from "../lib/bikingCounts";
import { fixedPageMeta } from "../lib/siteMeta";

/* The whole trail catalogue is hundreds of megabytes. The page title and the
   counts render at once; the list loads its records only on this page. */
const BikingBrowse = lazy(() => import("../components/BikingBrowse"));

/**
 * The Cycling & Riding group of the places browsing. Mountain Biking is the
 * only category with records in this piece; Gravel Cycling and Road Cycling
 * keep their tab and say they are not collected yet.
 */
export default function BikingPage() {
  return (
    <div className="content-page">
      <PageMetaTags meta={fixedPageMeta("/cycling")} />
      <PageHeader
        eyebrow="Places"
        title={
          <>
            Mountain biking places<span className="display-italic">.</span>
          </>
        }
        description={`${TRAIL_COUNT} mountain biking trails. ${OFFICIAL_TRAIL_COUNT} are checked against an official land-manager page; the rest are map data only and rank below them.`}
      />

      <PlaceGroupNav active="biking" />

      <Suspense fallback={<p className="place-status">Loading…</p>}>
        <BikingBrowse />
      </Suspense>
    </div>
  );
}
