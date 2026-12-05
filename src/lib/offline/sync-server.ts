import { eq } from "drizzle-orm";
import { db } from "@/db";
import { syncLog } from "@/db/schema";
import {
  validateOpPayload,
  type SyncOp,
  type SyncResult,
} from "./ops";
import {
  changeWorkOrderStatus,
  addWorkOrderNote,
  addWorkOrderTime,
  addWorkOrderPart,
  submitPmChecklist,
} from "@/app/(app)/work-orders/actions";
import type { ActionState } from "@/lib/form-state";

/**
 * Server-side replay of queued offline operations.
 *
 * The ops are applied by calling the very same server actions the online
 * forms use, so permission checks, state-machine rules, checklist
 * enforcement, stock consumption and audit logging cannot drift between the
 * online and offline paths. The only additions here are payload validation
 * and idempotency: each clientOpId is applied at most once, recorded in
 * sync_log, and replayed requests come back as "duplicate".
 */

function toFormData(data: Record<string, unknown>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && value !== null) {
      formData.set(key, String(value));
    }
  }
  return formData;
}

async function applyOp(op: SyncOp): Promise<SyncResult> {
  const validated = validateOpPayload(op.type, op.payload);
  if (!validated.ok) {
    return { clientOpId: op.clientOpId, status: "rejected", error: validated.error };
  }
  const payload = validated.data;
  const formData = toFormData(payload);

  let state: ActionState;
  switch (op.type) {
    case "wo_status":
      state = await changeWorkOrderStatus({}, formData);
      break;
    case "wo_note":
      state = await addWorkOrderNote({}, formData);
      break;
    case "wo_time":
      state = await addWorkOrderTime({}, formData);
      break;
    case "wo_part":
      state = await addWorkOrderPart({}, formData);
      break;
    case "wo_checklist":
      state = await submitPmChecklist({}, formData);
      break;
    default:
      throw new Error(`Unhandled operation type`);
  }

  if (state.error) {
    return { clientOpId: op.clientOpId, status: "rejected", error: state.error };
  }
  return { clientOpId: op.clientOpId, status: "applied" };
}

export async function replayOps(
  ops: SyncOp[],
  actorUserId: string,
): Promise<{ results: SyncResult[]; failedAt: string | null }> {
  const results: SyncResult[] = [];

  for (const op of ops) {
    // Idempotency first: a retry of an already-recorded op returns the
    // recorded outcome instead of touching business tables again.
    const [previous] = await db
      .select()
      .from(syncLog)
      .where(eq(syncLog.clientOpId, op.clientOpId))
      .limit(1);
    if (previous) {
      results.push(
        previous.result === "applied"
          ? { clientOpId: op.clientOpId, status: "duplicate" }
          : {
              clientOpId: op.clientOpId,
              status: "rejected",
              error: previous.error ?? "Previously rejected",
            },
      );
      continue;
    }

    let result: SyncResult;
    try {
      result = await applyOp(op);
    } catch {
      // Unexpected failure (database, session): stop the batch and let the
      // client retry later; applied ops are already idempotency-safe.
      return {
        results,
        failedAt: op.clientOpId,
      };
    }

    await db.insert(syncLog).values({
      clientOpId: op.clientOpId,
      opType: op.type,
      entityId:
        typeof op.payload.workOrderId === "string" ? op.payload.workOrderId : null,
      result: result.status === "applied" ? "applied" : "rejected",
      error: result.error ?? null,
      actorUserId,
    });

    results.push(result);
  }

  return { results, failedAt: null };
}
