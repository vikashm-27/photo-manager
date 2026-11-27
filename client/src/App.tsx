import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/admin/Login";
import EventsList from "./pages/admin/EventsList";
import EventUpload from "./pages/admin/EventUpload";
import EventSelections from "./pages/admin/EventSelections";
import Gallery from "./pages/client/Gallery";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<EventsList />} />
        <Route path="/admin/events/:id" element={<EventUpload />} />
        <Route path="/admin/events/:id/selections" element={<EventSelections />} />
        <Route path="/g/:slug" element={<Gallery />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
