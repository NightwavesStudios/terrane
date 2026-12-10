import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import ActivityDetailPage from "./pages/ActivityDetailPage";
import AlpineDetailPage from "./pages/AlpineDetailPage";
import AreaDetailPage from "./pages/AreaDetailPage";
import AreasPage from "./pages/AreasPage";
import CaveDetailPage from "./pages/CaveDetailPage";
import DataPage from "./pages/DataPage";
import ExperiencesPage from "./pages/ExperiencesPage";
import ExplorePage from "./pages/ExplorePage";
import FerrataDetailPage from "./pages/FerrataDetailPage";
import ListDetailPage from "./pages/ListDetailPage";
import ModerationPage from "./pages/ModerationPage";
import NotFoundPage from "./pages/NotFoundPage";
import PeakDetailPage from "./pages/PeakDetailPage";
import PlaceDetailPage from "./pages/PlaceDetailPage";
import PlacesPage from "./pages/PlacesPage";
import SavedPage from "./pages/SavedPage";
import SettingsPage from "./pages/SettingsPage";
import SignInPage from "./pages/SignInPage";
import TrailDetailPage from "./pages/TrailDetailPage";
import { LocationProvider } from "./state/LocationContext";
import { RecordProvider } from "./state/RecordContext";

export function AppRoutes() {
  return (
    <LocationProvider>
      <RecordProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<ExplorePage />} />
            <Route path="explore" element={<ExplorePage />} />
            {/* One catalogue surface. The old peak entry points open its summit tab. */}
            <Route path="catalogue" element={<PlacesPage initialTab="summits" />} />
            <Route path="peaks" element={<PlacesPage initialTab="summits" />} />
            <Route path="peaks/:slug" element={<PeakDetailPage />} />
            <Route path="areas" element={<AreasPage />} />
            <Route path="areas/:slug" element={<AreaDetailPage />} />
            <Route path="climbing" element={<PlacesPage key="climbing" initialTab="spots" />} />
            <Route path="summits" element={<PlacesPage key="summits" initialTab="summits" />} />
            <Route path="places" element={<PlacesPage key="places" />} />
            <Route path="places/:slug" element={<PlaceDetailPage />} />
            <Route path="ferrata/:slug" element={<FerrataDetailPage />} />
            <Route path="alpine/:slug" element={<AlpineDetailPage />} />
            <Route path="experiences" element={<ExperiencesPage />} />
            <Route path="activities" element={<PlacesPage key="activities" initialTab="water" />} />
            <Route path="activities/climbing" element={<PlacesPage key="climbing-activities" initialTab="climbing" />} />
            <Route path="activities/mountains-trails" element={<PlacesPage key="mountains-trails" initialTab="mountains-trails" />} />
            <Route path="activities/caving" element={<PlacesPage key="caving-activities" initialTab="caving" />} />
            {/* Paddling is a water discipline now. Keep the old URL working. */}
            <Route path="activities/paddling" element={<PlacesPage key="paddling" initialTab="water" />} />
            <Route path="activities/water" element={<PlacesPage key="water" initialTab="water" />} />
            <Route path="activities/cycling-riding" element={<PlacesPage key="cycling-riding" initialTab="cycling-riding" />} />
            <Route path="activities/snow-ice" element={<PlacesPage key="snow-ice" initialTab="snow-ice" />} />
            <Route path="activities/air" element={<PlacesPage key="air" initialTab="air" />} />
            {/* Retired category URLs keep working with the matching new group. */}
            <Route path="activities/trail" element={<PlacesPage key="trail" initialTab="mountains-trails" />} />
            <Route path="activities/snow" element={<PlacesPage key="snow" initialTab="snow-ice" />} />
            <Route path="activities/wheels" element={<PlacesPage key="wheels" initialTab="cycling-riding" />} />
            <Route path="activities/vertical" element={<PlacesPage key="vertical" initialTab="climbing" />} />
            <Route path="activities/:slug" element={<ActivityDetailPage />} />
            <Route path="trails/:slug" element={<TrailDetailPage />} />
            <Route path="caves" element={<PlacesPage key="caves" initialTab="caves" />} />
            <Route path="caves/:slug" element={<CaveDetailPage />} />
            <Route path="moderation" element={<ModerationPage />} />
            {/* Saved is an account state, not a 404. Both URLs show the lists
                when signed in and the sign-in prompt when signed out. */}
            <Route path="saved" element={<SavedPage />} />
            <Route path="collections" element={<SavedPage />} />
            {/* The publisher-list index is retired; list records keep their pages. */}
            <Route path="lists" element={<Navigate to="/places" replace />} />
            <Route path="lists/:slug" element={<ListDetailPage />} />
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
