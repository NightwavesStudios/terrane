import PageHeader from "../components/PageHeader";
import PlaceGroupNav from "../components/PlaceGroupNav";
import BikingBrowse from "../components/BikingBrowse";
import { TRAIL_COUNT } from "../lib/biking";

/**
 * The Cycling & Riding group of the places browsing. Mountain Biking is the
 * only category with records in this piece; Gravel Cycling and Road Cycling
 * keep their tab and say they are not collected yet.
 */
export default function BikingPage() {
  return (
    <div className="content-page">
      <PageHeader
        eyebrow="Places"
        title={
          <>
            Cycling &amp; Riding<span className="display-italic">.</span>
          </>
        }
        description={`${TRAIL_COUNT} mountain biking trails.`}
      />

      <PlaceGroupNav active="biking" />

      <BikingBrowse />
    </div>
  );
}
