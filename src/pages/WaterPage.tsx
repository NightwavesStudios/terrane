import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import PlaceGroupNav from "../components/PlaceGroupNav";
import SurfingBrowse from "../components/SurfingBrowse";
import { SURF_BREAKS, SURF_BREAK_COUNT, SURF_REGION } from "../lib/surfing";
import { fixedPageMeta } from "../lib/siteMeta";

/**
 * The Water group of the places browsing. It holds one group for now, Surfing.
 * The count comes from the published records, never from a typed figure.
 */
export default function WaterPage() {
  return (
    <div className="content-page">
      <PageMetaTags
        meta={fixedPageMeta("/water", {
          items: SURF_BREAKS.map((entry) => ({
            name: entry.name,
            path: `/water/surfing/${entry.slug}`,
          })),
        })}
      />
      <PageHeader
        eyebrow="Places"
        title={
          <>
            Surfing places<span className="display-italic">.</span>
          </>
        }
        description={`${SURF_BREAK_COUNT} surf breaks in ${SURF_REGION}.`}
      />

      <PlaceGroupNav active="water" />

      <SurfingBrowse />
    </div>
  );
}
