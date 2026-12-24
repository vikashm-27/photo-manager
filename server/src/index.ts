import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import authRoutes from "./routes/auth";
import adminEventsRoutes from "./routes/adminEvents";
import adminUploadsRoutes from "./routes/adminUploads";
import superAdminRoutes from "./routes/superAdmin";
import galleryRoutes from "./routes/gallery";
import mediaRoutes from "./routes/media";
import webhookRoutes from "./routes/webhooks";

const app = express();
app.set("trust proxy", 1);

const port = Number(process.env.PORT || 4000);
const isProd = process.env.NODE_ENV === "production";
const configuredOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const allowedOrigins = isProd
  ? configuredOrigins
  : Array.from(new Set([...configuredOrigins, "http://localhost:5173"]));

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", ...allowedOrigins, "https:"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const originHeader = req.headers.origin;
    const refererHeader = req.headers.referer;
    if (originHeader && !allowedOrigins.includes(originHeader)) {
      res.status(403).json({ error: "Cross-origin request forbidden" });
      return;
    }
    if (!originHeader && refererHeader) {
      try {
        if (!allowedOrigins.includes(new URL(refererHeader).origin)) {
          res.status(403).json({ error: "Cross-origin referer forbidden" });
          return;
        }
      } catch {
        res.status(403).json({ error: "Invalid referer" });
        return;
      }
    }
  }
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("CORS origin not allowed"));
      }
    },
    credentials: true,
  })
);

app.use(cookieParser());
// Mount raw-body webhook route BEFORE express.json() for HMAC signature verification
app.use("/api/webhooks", express.raw({ type: "application/json" }), webhookRoutes);
app.use(express.json({ limit: "100kb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "mementa-api" });
});

const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || "unknown"),
  message: { error: "Too many requests. Please slow down." },
});
app.use("/api", generalApiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/admin/auth", authRoutes);
app.use("/api/admin/events", express.json({ limit: "1mb" }), adminEventsRoutes);
app.use("/api/admin/events", express.json({ limit: "1mb" }), adminUploadsRoutes);
app.use("/api/super-admin", superAdminRoutes);
app.use("/api/gallery", express.json({ limit: "1mb" }), galleryRoutes);
app.use("/media", mediaRoutes);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (!isProd) {
      console.error("Unhandled error:", err.message);
    }
    res.status(500).json({ error: "Internal server error" });
  }
);

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
