export const BRAND = {
  appName: import.meta.env.VITE_APP_NAME || "Vikash Studios",
  tagline: import.meta.env.VITE_APP_TAGLINE || "Editorial Client Proofing",
  rootDomain: import.meta.env.VITE_ROOT_DOMAIN || "vikashstudios.com",
  apiUrl: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  mediaUrl: import.meta.env.VITE_MEDIA_URL || "http://localhost:5000/media",
  supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || "support@vikashstudios.com",
} as const;
