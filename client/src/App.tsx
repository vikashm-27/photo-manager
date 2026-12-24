import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Landing from "./pages/public/Landing";
import Gallery from "./pages/client/Gallery";
import ErrorBoundary from "./components/ErrorBoundary";
import ProtectedRoute from "./components/auth/ProtectedRoute";

const Login = lazy(() => import("./pages/admin/Login"));
const Signup = lazy(() => import("./pages/admin/Signup"));
const ResetPassword = lazy(() => import("./pages/admin/ResetPassword"));
const EventsList = lazy(() => import("./pages/admin/EventsList"));
const EventUpload = lazy(() => import("./pages/admin/EventUpload"));
const EventSelections = lazy(() => import("./pages/admin/EventSelections"));
const Settings = lazy(() => import("./pages/admin/Settings"));
const SuperAdminDashboard = lazy(() => import("./pages/super-admin/SuperAdminDashboard"));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-xs text-zinc-400">
            Loading...
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin/login" element={<Login />} />
          <Route path="/admin/signup" element={<Signup />} />
          <Route path="/admin/reset-password" element={<ResetPassword />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <EventsList />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/events/:id"
            element={
              <ProtectedRoute>
                <EventUpload />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/events/:id/selections"
            element={
              <ProtectedRoute>
                <EventSelections />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/settings"
            element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/super-admin"
            element={
              <ProtectedRoute requireRole="super_admin">
                <SuperAdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/g/:slug"
            element={
              <ErrorBoundary>
                <Gallery />
              </ErrorBoundary>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
