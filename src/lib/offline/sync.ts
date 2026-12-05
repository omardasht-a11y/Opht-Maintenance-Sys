import { offlineDb, type QueuedOp } from "./db";
import {
  syncResponseSchema,
  type SyncOp,
  type SyncOpType,
} from "./ops";

/**
 * The sync engine: replays the outbox to POST /api/sync in creation order.
 *
 * Rules:
 * - Ops are applied server-side in the order queued, so a status change made
 *   before a note stays in that order.
 * - A network failure stops the flush and keeps the queue intact; attempts
 *   are counted so the UI can show a stuck op.
 * - "applied" and "duplicate" both clear the op (a duplicate means a previous
 *   flush did land, the response was just lost).
 * - "rejected" moves the op to the rejected table with the server's reason;
 *   the technician decides whether to fix it as a new entry or drop it.
 * - 401 means the session expired on the road: the queue is kept and the
 *   caller surfaces a sign-in prompt.
 */

export type FlushOutcome =
  | { kind: "idle" }
  | { kind: "synced"; applied: number; duplicates: number; rejected: number }
  | { kind: "offline" }
  | { kind: "unauthenticated" }
  | { kind: "failed"; error: string };

export async function enqueueOp(
  type: SyncOpType,
  payload: Record<string, unknown>,
): Promise<string> {
  const clientOpId = crypto.randomUUID();
  const op: QueuedOp = {
    clientOpId,
    type,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
    lastAttemptAt: null,
  };
  await offlineDb.outbox.put(op);
  return clientOpId;
}

export async function flushOutbox(): Promise<FlushOutcome> {
  const queued = await offlineDb.outbox.orderBy("createdAt").toArray();
  if (queued.length === 0) return { kind: "idle" };

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { kind: "offline" };
  }

  const ops: SyncOp[] = queued.map((op) => ({
    clientOpId: op.clientOpId,
    type: op.type,
    payload: op.payload,
    createdAt: op.createdAt,
  }));

  let response: Response;
  try {
    response = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ops }),
    });
  } catch {
    await markAttempt(queued, "Network unreachable");
    return { kind: "offline" };
  }

  if (response.status === 401) {
    return { kind: "unauthenticated" };
  }

  if (!response.ok) {
    const error = `Sync request failed (${response.status})`;
    await markAttempt(queued, error);
    return { kind: "failed", error };
  }

  const parsed = syncResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    const error = "Sync server returned an unexpected response";
    await markAttempt(queued, error);
    return { kind: "failed", error };
  }

  const byId = new Map(parsed.data.results.map((r) => [r.clientOpId, r]));
  let applied = 0;
  let duplicates = 0;
  let rejected = 0;

  for (const op of queued) {
    const result = byId.get(op.clientOpId);
    if (!result) {
      // Server did not account for this op; leave it queued for the next flush.
      await markAttempt([op], "No result returned for operation");
      continue;
    }
    if (result.status === "applied" || result.status === "duplicate") {
      await offlineDb.outbox.delete(op.clientOpId);
      if (result.status === "applied") applied += 1;
      else duplicates += 1;
    } else {
      await offlineDb.outbox.delete(op.clientOpId);
      await offlineDb.rejected.put({
        clientOpId: op.clientOpId,
        type: op.type,
        payload: op.payload,
        error: result.error ?? "Rejected by the server",
        rejectedAt: new Date().toISOString(),
      });
      rejected += 1;
    }
  }

  return { kind: "synced", applied, duplicates, rejected };
}

async function markAttempt(ops: QueuedOp[], error: string): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all(
    ops.map((op) =>
      offlineDb.outbox.update(op.clientOpId, {
        attempts: op.attempts + 1,
        lastError: error,
        lastAttemptAt: now,
      }),
    ),
  );
}

/** Drop a rejected op the technician has acknowledged. */
export async function dismissRejectedOp(clientOpId: string): Promise<void> {
  await offlineDb.rejected.delete(clientOpId);
}

/**
 * Re-submit a rejected op as a fresh queue entry (new id, keeps the payload)
 * after the technician edited or re-validated it.
 */
export async function retryRejectedOp(clientOpId: string): Promise<string | null> {
  const op = await offlineDb.rejected.get(clientOpId);
  if (!op) return null;
  await offlineDb.rejected.delete(clientOpId);
  return enqueueOp(op.type, op.payload);
}
