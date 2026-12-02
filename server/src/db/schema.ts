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

export const userRoleEnum = pgEnum("user_role", ["admin", "staff"]);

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
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRoleEnum("role").default("staff").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    clientName: text("client_name").notNull(),
    eventDate: text("event_date"),
    selectionLimit: integer("selection_limit").default(450).notNull(),
    passwordHash: text("password_hash").notNull(),
    galleryPasscode: text("gallery_passcode"),
    watermarkEnabled: boolean("watermark_enabled").default(false).notNull(),
    status: eventStatusEnum("status").default("draft").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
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
