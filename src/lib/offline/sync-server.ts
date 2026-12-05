import { and, eq } from "drizzle-orm";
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
 * online and offline paths.
 *
 * Idempotency is enforced atomically: we claim `client_op_id` in `sync_log`
 * with `ON CONFLICT DO NOTHING` before running the action so two concurrent
 * flushes of the same op can never execute the mutation twice.
 */

export function toFormData(data: Record<string, unknown>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && value !== null) {
      // Work-order server actions validate the target work order as `id`,
      // while offline sync ops store it as `workOrderId`.
      const targetKey = key === "workOrderId" ? "id" : key;
      formData.set(targetKey, String(value));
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
    const entityId =
      typeof op.payload.workOrderId === "string" ? op.payload.workOrderId : null;

    // Atomically claim the clientOpId before running the business action.
    const claimed = await db
      .insert(syncLog)
      .values({
        clientOpId: op.clientOpId,
        opType: op.type,
        entityId,
        result: "pending",
        error: null,
        actorUserId,
      })
      .onConflictDoNothing({ target: syncLog.clientOpId })
      .returning({ clientOpId: syncLog.clientOpId });

    if (claimed.length === 0) {
      // Another request already claimed or finished this op.
      const [previous] = await db
        .select()
        .from(syncLog)
        .where(eq(syncLog.clientOpId, op.clientOpId))
        .limit(1);

      if (!previous || previous.result === "pending") {
        // Still in-flight elsewhere: stop and let the client retry shortly.
        return { results, failedAt: op.clientOpId };
      }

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
    } catch (error) {
      // Authorization errors are terminal; transient DB/network errors release
      // the pending claim so the client can safely retry later.
      if (error instanceof Error && error.message.startsWith("Forbidden")) {
        result = {
          clientOpId: op.clientOpId,
          status: "rejected",
          error: error.message,
        };
      } else {
        await db
          .delete(syncLog)
          .where(
            and(
              eq(syncLog.clientOpId, op.clientOpId),
              eq(syncLog.result, "pending"),
            ),
          );
        return {
          results,
          failedAt: op.clientOpId,
        };
      }
    }

    await db
      .update(syncLog)
      .set({
        result: result.status === "applied" ? "applied" : "rejected",
        error: result.error ?? null,
      })
      .where(eq(syncLog.clientOpId, op.clientOpId));

    results.push(result);
  }

  return { results, failedAt: null };
}
