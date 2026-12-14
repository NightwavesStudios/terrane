import PageHeader from "../components/PageHeader";
import PageMetaTags from "../components/PageMetaTags";
import PlaceGroupNav from "../components/PlaceGroupNav";
import CavingBrowse from "../components/CavingBrowse";
import { CAVE_COUNT, loadCaves } from "../lib/caving";
import { fixedPageMeta } from "../lib/siteMeta";

/**
 * The Caving group of the places browsing: Show Caves and Guided Caves, over
 * one record per cave. `/places?group=caving` sends the reader here, so the
 * group has one address and one list.
 */
export default function CavingPage() {
  return (
    <div className="content-page">
      <PageMetaTags
        meta={fixedPageMeta("/caving", {
          items: loadCaves().map((cave) => ({
            name: cave.name,
            path: `/caving/${cave.slug}`,
          })),
        })}
      />
      <PageHeader
        eyebrow="Places"
        title={
          <>
            Caving places<span className="display-italic">.</span>
          </>
        }
        description={`${CAVE_COUNT} caves with an official public visit.`}
      />

      <PlaceGroupNav active="caving" />

      <CavingBrowse />
    </div>
  );
}
