import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Landing from "./pages/public/Landing";
import Gallery from "./pages/client/Gallery";

const Login = lazy(() => import("./pages/admin/Login"));
const EventsList = lazy(() => import("./pages/admin/EventsList"));
const EventUpload = lazy(() => import("./pages/admin/EventUpload"));
const EventSelections = lazy(() => import("./pages/admin/EventSelections"));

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
          <Route path="/admin" element={<EventsList />} />
          <Route path="/admin/events/:id" element={<EventUpload />} />
          <Route path="/admin/events/:id/selections" element={<EventSelections />} />
          <Route path="/g/:slug" element={<Gallery />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
