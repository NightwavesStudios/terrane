import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import ActivityDetailPage from "./pages/ActivityDetailPage";
import AreaDetailPage from "./pages/AreaDetailPage";
import AreasPage from "./pages/AreasPage";
import CaveDetailPage from "./pages/CaveDetailPage";
import CollectionsPage from "./pages/CollectionsPage";
import DataPage from "./pages/DataPage";
import ExplorePage from "./pages/ExplorePage";
import ImportPage from "./pages/ImportPage";
import ListDetailPage from "./pages/ListDetailPage";
import LogPage from "./pages/LogPage";
import ModerationPage from "./pages/ModerationPage";
import NotFoundPage from "./pages/NotFoundPage";
import PeakDetailPage from "./pages/PeakDetailPage";
import PlaceDetailPage from "./pages/PlaceDetailPage";
import PlacesPage from "./pages/PlacesPage";
import ProgressPage from "./pages/ProgressPage";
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
          {/* One catalogue surface. The old peak entry points open its summit tab. */}
          <Route path="catalogue" element={<PlacesPage initialTab="summits" />} />
          <Route path="peaks" element={<PlacesPage initialTab="summits" />} />
          <Route path="peaks/:slug" element={<PeakDetailPage />} />
          <Route path="areas" element={<AreasPage />} />
          <Route path="areas/:slug" element={<AreaDetailPage />} />
          <Route path="places" element={<PlacesPage />} />
          <Route path="places/:slug" element={<PlaceDetailPage />} />
          <Route path="activities" element={<PlacesPage initialTab="activities" />} />
          <Route path="activities/:slug" element={<ActivityDetailPage />} />
          <Route path="caves" element={<PlacesPage initialTab="caves" />} />
          <Route path="caves/:slug" element={<CaveDetailPage />} />
          <Route path="moderation" element={<ModerationPage />} />
          <Route path="collections" element={<CollectionsPage />} />
          {/* The publisher-list index is retired; list records keep their pages. */}
          <Route path="lists" element={<Navigate to="/progress" replace />} />
          <Route path="lists/:slug" element={<ListDetailPage />} />
          <Route path="log" element={<LogPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="progress" element={<ProgressPage />} />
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
