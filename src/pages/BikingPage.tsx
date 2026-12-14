import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import PlaceGroupNav from "../components/PlaceGroupNav";
import BikingBrowse from "../components/BikingBrowse";
import { OFFICIAL_TRAIL_COUNT, TRAILS, TRAIL_COUNT } from "../lib/biking";
import { fixedPageMeta } from "../lib/siteMeta";

/**
 * The Cycling & Riding group of the places browsing. Mountain Biking is the
 * only category with records in this piece; Gravel Cycling and Road Cycling
 * keep their tab and say they are not collected yet.
 */
export default function BikingPage() {
  return (
    <div className="content-page">
      <PageMetaTags
        meta={fixedPageMeta("/cycling", {
          items: TRAILS.map((trail) => ({
            name: trail.name,
            path: `/cycling/${trail.slug}`,
          })),
        })}
      />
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

      <BikingBrowse />
    </div>
  );
}
