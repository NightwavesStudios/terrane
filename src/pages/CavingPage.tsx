import PageHeader from "../components/PageHeader";
import PlaceGroupNav from "../components/PlaceGroupNav";
import CavingBrowse from "../components/CavingBrowse";
import { CAVE_COUNT } from "../lib/caving";

/**
 * The Caving group of the places browsing: Show Caves and Guided Caves, over
 * one record per cave. `/places?group=caving` sends the reader here, so the
 * group has one address and one list.
 */
export default function CavingPage() {
  return (
    <div className="content-page">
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
