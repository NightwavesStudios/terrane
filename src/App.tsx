import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import AlpineDetailPage from "./pages/AlpineDetailPage";
import BikingPage from "./pages/BikingPage";
import CaveDetailPage from "./pages/CaveDetailPage";
import CavingPage from "./pages/CavingPage";
import DataPage from "./pages/DataPage";
import ExplorePage from "./pages/ExplorePage";
import FerrataDetailPage from "./pages/FerrataDetailPage";
import ModerationPage from "./pages/ModerationPage";
import NotFoundPage from "./pages/NotFoundPage";
import PlaceDetailPage from "./pages/PlaceDetailPage";
import PlacesPage from "./pages/PlacesPage";
import SavedPage from "./pages/SavedPage";
import SettingsPage from "./pages/SettingsPage";
import SignInPage from "./pages/SignInPage";
import SurfBreakPage from "./pages/SurfBreakPage";
import WaterPage from "./pages/WaterPage";
import { LocationProvider } from "./state/LocationContext";
import { RecordProvider } from "./state/RecordContext";

/* The biking catalogue is hundreds of megabytes of trail records. The trail
   list and the trail page load it only when a cycling page opens, never with
   the map at startup. */
const TrailDetailPage = lazy(() => import("./pages/TrailDetailPage"));

function RouteLoading() {
  return (
    <div className="content-page">
      <p className="place-status">Loading…</p>
    </div>
  );
}

export function AppRoutes() {
  return (
    <LocationProvider>
      <RecordProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<ExplorePage />} />
            <Route path="explore" element={<ExplorePage />} />
            <Route path="climbing" element={<PlacesPage />} />
            <Route path="places" element={<PlacesPage />} />
            <Route path="places/:slug" element={<PlaceDetailPage />} />
            <Route path="ferrata/:slug" element={<FerrataDetailPage />} />
            <Route path="alpine/:slug" element={<AlpineDetailPage />} />
            {/* The caving group sits beside climbing. A cave keeps one page,
                and its visits live on that page. */}
            <Route path="caving" element={<CavingPage />} />
            <Route path="caving/:slug" element={<CaveDetailPage />} />
            {/* Cycling & Riding sits beside caving. One record is one whole
                trail; the riding areas keep their own records. */}
            <Route path="cycling" element={<BikingPage />} />
            <Route
              path="cycling/:slug"
              element={
                <Suspense fallback={<RouteLoading />}>
                  <TrailDetailPage />
                </Suspense>
              }
            />
            {/* The Water group holds one group for now, Surfing: one point per
                named surf break. */}
            <Route path="water" element={<WaterPage />} />
            <Route path="water/surfing/:slug" element={<SurfBreakPage />} />
            {/* The summit layer, its ranges and the old catalogue page are
                retired. Every peak URL lands on the climbing places, which are
                the catalogue that remains. */}
            <Route path="catalogue" element={<Navigate to="/places" replace />} />
            <Route path="peaks/*" element={<Navigate to="/climbing" replace />} />
            <Route path="summits/*" element={<Navigate to="/climbing" replace />} />
            <Route path="areas/*" element={<Navigate to="/climbing" replace />} />
            {/* Caves, activities and trails are retired too. Their old URLs
                land on the climbing places. */}
            <Route path="caves/*" element={<Navigate to="/climbing" replace />} />
            <Route path="activities/water" element={<Navigate to="/water" replace />} />
            <Route path="activities/*" element={<Navigate to="/climbing" replace />} />
            <Route path="trails/*" element={<Navigate to="/climbing" replace />} />
            {/* Experiences had no published content and described the activity
                places; the route now returns to the catalogue. */}
            <Route path="experiences" element={<Navigate to="/places" replace />} />
            <Route path="moderation" element={<ModerationPage />} />
            {/* Saved is a page, not a 404, and both URLs show the saved lists.
                A save needs no account and no session. */}
            <Route path="saved" element={<SavedPage />} />
            <Route path="collections" element={<SavedPage />} />
            {/* Publisher lists are retired; old list links go to the climbing
                places. */}
            <Route path="lists/*" element={<Navigate to="/climbing" replace />} />
            {/* Retired personal-record URLs now return to discovery. */}
            <Route path="log" element={<Navigate to="/" replace />} />
            <Route path="import" element={<Navigate to="/" replace />} />
            <Route path="progress" element={<Navigate to="/" replace />} />
            <Route path="signin" element={<SignInPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="about/data" element={<DataPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </RecordProvider>
    </LocationProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
