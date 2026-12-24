import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  jsonb,
  vector,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["admin", "staff", "super_admin"]);

export const studioPlanEnum = pgEnum("studio_plan", ["trial", "starter", "boutique", "pro"]);

export const studios = pgTable(
  "studios",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    customDomain: text("custom_domain").unique(),
    logoUrl: text("logo_url"),
    brandColor: text("brand_color").default("#18181b").notNull(),
    plan: studioPlanEnum("plan").default("trial").notNull(),
    storageUsedBytes: bigint("storage_used_bytes", { mode: "number" }).default(0).notNull(),
    storageLimitBytes: bigint("storage_limit_bytes", { mode: "number" })
      .default(5 * 1024 * 1024 * 1024)
      .notNull(),
    eventLimit: integer("event_limit").default(3).notNull(),
    tokenVersion: integer("token_version").default(1).notNull(),
    lastQuotaAlertPct: integer("last_quota_alert_pct").default(0).notNull(),
    isSuspended: boolean("is_suspended").default(false).notNull(),
    suspendedReason: text("suspended_reason"),
    internalNotes: text("internal_notes"),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    instagramUrl: text("instagram_url"),
    whatsappNumber: text("whatsapp_number"),
    websiteUrl: text("website_url"),
    razorpayCustomerId: text("razorpay_customer_id"),
    razorpaySubscriptionId: text("razorpay_subscription_id"),
    subscriptionStatus: text("subscription_status").default("inactive").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("studios_slug_idx").on(table.slug)]
);

export const eventStatusEnum = pgEnum("event_status", [
  "draft",
  "ready",
  "submitted",
  "locked",
]);

export const photoStatusEnum = pgEnum("photo_status", [
  "uploading",
  "ready",
  "failed",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRoleEnum("role").default("staff").notNull(),
  failedLoginAttempts: integer("failed_login_attempts").default(0).notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  totpSecretEncrypted: text("totp_secret_encrypted"),
  totpEnabled: boolean("totp_enabled").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    refreshTokenHash: text("refresh_token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("admin_sessions_user_idx").on(table.userId)]
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("password_reset_tokens_user_idx").on(table.userId)]
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    clientName: text("client_name").notNull(),
    eventDate: text("event_date"),
    selectionLimit: integer("selection_limit").default(450).notNull(),
    passwordHash: text("password_hash").notNull(),
    galleryPasscode: text("gallery_passcode"),
    coverPhotoId: uuid("cover_photo_id"),
    pinVersion: integer("pin_version").default(1).notNull(),
    watermarkEnabled: boolean("watermark_enabled").default(false).notNull(),
    allowGuestDownloads: boolean("allow_guest_downloads").default(false).notNull(),
    coverStyle: text("cover_style").default("full").notNull(),
    status: eventStatusEnum("status").default("draft").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    expiryWarned: boolean("expiry_warned").default(false).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("events_slug_idx").on(table.slug),
    index("events_status_idx").on(table.status),
  ]
);

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("folders_event_id_idx").on(table.eventId),
    uniqueIndex("folders_event_name_unique").on(table.eventId, table.name),
  ]
);

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").references(() => folders.id, {
      onDelete: "set null",
    }),
    originalFilename: text("original_filename").notNull(),
    thumbKey: text("thumb_key").notNull(),
    previewKey: text("preview_key").notNull(),
    originalKey: text("original_key"),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    blurhash: text("blurhash").notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    lastModifiedMs: bigint("last_modified_ms", { mode: "number" }).default(0).notNull(),
    faceIndexed: boolean("face_indexed").default(false).notNull(),
    status: photoStatusEnum("status").default("ready").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("photos_event_id_idx").on(table.eventId),
    index("photos_folder_id_idx").on(table.folderId),
    uniqueIndex("photos_event_folder_file_identity_unique").on(
      table.eventId,
      table.folderId,
      table.originalFilename,
      table.fileSizeBytes,
      table.lastModifiedMs
    ),
  ]
);

export const selections = pgTable(
  "selections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    photoId: uuid("photo_id")
      .notNull()
      .references(() => photos.id, { onDelete: "cascade" }),
    deviceId: text("device_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("selections_event_id_idx").on(table.eventId),
    uniqueIndex("selections_event_photo_unique").on(table.eventId, table.photoId),
  ]
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    photoId: uuid("photo_id")
      .notNull()
      .references(() => photos.id, { onDelete: "cascade" }),
    authorName: text("author_name").default("Client").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("comments_event_id_idx").on(table.eventId),
    index("comments_photo_id_idx").on(table.photoId),
  ]
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    totalSelected: integer("total_selected").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("submissions_event_id_idx").on(table.eventId)]
);

export const photoFaces = pgTable(
  "photo_faces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    photoId: uuid("photo_id")
      .notNull()
      .references(() => photos.id, { onDelete: "cascade" }),
    descriptor: vector("descriptor", { dimensions: 512 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("photo_faces_event_id_idx").on(table.eventId),
    index("photo_faces_photo_id_idx").on(table.photoId),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studioId: uuid("studio_id").references(() => studios.id, { onDelete: "cascade" }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    actorType: text("actor_type").notNull(), // admin | client | system
    actorId: text("actor_id"),
    action: text("action").notNull(), // event_created | gallery_submitted | gallery_unlocked | event_deleted | plan_upgraded
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("audit_logs_studio_id_idx").on(table.studioId),
    index("audit_logs_created_at_idx").on(table.createdAt),
  ]
);

export const billingWebhookEvents = pgTable("billing_webhook_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  providerEventId: text("provider_event_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const platformSettings = pgTable("platform_settings", {
  id: integer("id").primaryKey(),
  signupsEnabled: boolean("signups_enabled").default(true).notNull(),
  maintenanceMode: boolean("maintenance_mode").default(false).notNull(),
  announcementBanner: text("announcement_banner"),
  announcementEnabled: boolean("announcement_enabled").default(false).notNull(),
  defaultStorageLimitBytes: bigint("default_storage_limit_bytes", { mode: "number" })
    .default(5 * 1024 * 1024 * 1024)
    .notNull(),
  defaultEventLimit: integer("default_event_limit").default(3).notNull(),
  faceSearchGloballyEnabled: boolean("face_search_globally_enabled").default(true).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
});

export const supportSessions = pgTable("support_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerUserId: uuid("owner_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  targetStudioId: uuid("target_studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
