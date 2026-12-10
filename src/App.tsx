import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import AlpineDetailPage from "./pages/AlpineDetailPage";
import AreaDetailPage from "./pages/AreaDetailPage";
import AreasPage from "./pages/AreasPage";
import DataPage from "./pages/DataPage";
import ExplorePage from "./pages/ExplorePage";
import FerrataDetailPage from "./pages/FerrataDetailPage";
import ModerationPage from "./pages/ModerationPage";
import NotFoundPage from "./pages/NotFoundPage";
import PeakDetailPage from "./pages/PeakDetailPage";
import PlaceDetailPage from "./pages/PlaceDetailPage";
import PlacesPage from "./pages/PlacesPage";
import SavedPage from "./pages/SavedPage";
import SettingsPage from "./pages/SettingsPage";
import SignInPage from "./pages/SignInPage";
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
            {/* Caves, activities and trails are retired. Their old URLs land on
                the climbing places, which are the catalogue that remains. */}
            <Route path="caves/*" element={<Navigate to="/climbing" replace />} />
            <Route path="activities/*" element={<Navigate to="/climbing" replace />} />
            <Route path="trails/*" element={<Navigate to="/climbing" replace />} />
            {/* Experiences had no published content and described the activity
                places; the route now returns to the catalogue. */}
            <Route path="experiences" element={<Navigate to="/places" replace />} />
            <Route path="moderation" element={<ModerationPage />} />
            {/* Saved is an account state, not a 404. Both URLs show the saved
                places when signed in and the sign-in prompt when signed out. */}
            <Route path="saved" element={<SavedPage />} />
            <Route path="collections" element={<SavedPage />} />
            {/* Publisher lists are retired; old list links go to the peaks. */}
            <Route path="lists/*" element={<Navigate to="/peaks" replace />} />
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
