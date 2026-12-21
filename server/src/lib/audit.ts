import { db } from "../db";
import { auditLogs } from "../db/schema";

export type AuditAction =
  | "event_created"
  | "gallery_submitted"
  | "gallery_unlocked"
  | "event_deleted"
  | "plan_upgraded";

export async function logAuditEvent(params: {
  studioId: string | null;
  eventId?: string | null;
  actorType: "admin" | "client" | "system";
  actorId?: string | null;
  action: AuditAction;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      studioId: params.studioId,
      eventId: params.eventId ?? null,
      actorType: params.actorType,
      actorId: params.actorId ?? null,
      action: params.action,
      metadata: params.metadata ?? null,
    });
  } catch (err) {
    console.error("[audit] Failed to write audit log:", err);
  }
}
