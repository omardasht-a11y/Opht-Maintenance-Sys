import { db } from "./index";
import { auditLog } from "./schema";

type AuditActor = {
  id?: string | null;
  email?: string | null;
};

type AuditInput = {
  actor: AuditActor | null;
  action:
    | "create"
    | "update"
    | "delete"
    | "status_change"
    | "login"
    | "logout"
    | "activate"
    | "terminate"
    | "issue"
    | "void"
    | "mark_paid"
    | "add_device"
    | "remove_device";
  entity: string;
  entityId?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  source?: "web" | "sync" | "system";
  ipAddress?: string | null;
};

/**
 * Append-only audit trail. Never throws into business logic: a failed audit
 * write is logged server-side but must not roll back the user's action.
 * ISO 13485-style record keeping depends on this table, so failures alert
 * via console.error and are picked up by monitoring.
 */
export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await db.insert(auditLog).values({
      actorUserId: input.actor?.id ?? null,
      actorEmail: input.actor?.email ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      oldValues: input.oldValues ?? null,
      newValues: input.newValues ?? null,
      source: input.source ?? "web",
      ipAddress: input.ipAddress ?? null,
    });
  } catch (error) {
    console.error("[audit] failed to record audit entry", {
      entity: input.entity,
      entityId: input.entityId,
      action: input.action,
      error,
    });
  }
}

/** Strips fields that must never land in the audit trail. */
export function scrub<T extends Record<string, unknown>>(
  values: T | null | undefined,
): Record<string, unknown> | null {
  if (!values) return null;
  const rest: Record<string, unknown> = { ...values };
  delete rest.passwordHash; // never audit password hashes
  return rest;
}
