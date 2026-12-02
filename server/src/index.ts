import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth";
import adminEventsRoutes from "./routes/adminEvents";
import adminUploadsRoutes from "./routes/adminUploads";
import galleryRoutes from "./routes/gallery";
import mediaRoutes from "./routes/media";

const app = express();
app.set("trust proxy", 1);
const port = Number(process.env.PORT || 4000);
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: "5mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "photo-studio-gallery-api" });
});

app.use("/api/auth", authRoutes);
app.use("/api/admin/events", adminEventsRoutes);
app.use("/api/admin/events", adminUploadsRoutes);
app.use("/api/gallery", galleryRoutes);
app.use("/media", mediaRoutes);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("Unhandled error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
);

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
