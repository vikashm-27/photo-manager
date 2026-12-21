const rawCors = process.env.CORS_ORIGIN || process.env.CLIENT_ORIGIN || "http://localhost:5173";

export const BRAND = {
  appName: process.env.APP_NAME || "Mementa",
  rootDomain: process.env.ROOT_DOMAIN || "mementa.com",
  frontendUrl: process.env.FRONTEND_URL || process.env.CLIENT_ORIGIN || "http://localhost:5173",
  corsOrigins: rawCors
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  cookieDomain: process.env.COOKIE_DOMAIN || "",
  fromEmail: process.env.FROM_EMAIL || "noreply@mementa.com",
  adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL || "",
} as const;

export const BRAND_NAME = BRAND.appName;
