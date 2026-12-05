"use client";

import { useActionState } from "react";
import { enqueueOp } from "./sync";
import type { SyncOpType } from "./ops";
import type { ActionState } from "@/lib/form-state";

/**
 * Wraps a server action with offline resilience.
 *
 * Online: the action runs as usual. Offline, or when the request fails
 * because the connection dropped mid-flight, the submission is queued in
 * IndexedDB (via buildOp) and replayed later by the sync engine, which calls
 * the same server action server-side. The user sees a "queued" confirmation
 * either way, so field work never blocks on connectivity.
 */
export function useQueuedAction(
  serverAction: (prev: ActionState, formData: FormData) => Promise<ActionState>,
  buildOp: (formData: FormData) => { type: SyncOpType; payload: Record<string, unknown> } | null,
) {
  return useActionState(
    async (prev: ActionState, formData: FormData): Promise<ActionState> => {
      const offline =
        typeof navigator !== "undefined" && navigator.onLine === false;

      if (offline) {
        const op = buildOp(formData);
        if (!op) return { error: "This entry cannot be queued offline." };
        await enqueueOp(op.type, op.payload);
        window.dispatchEvent(new Event("opht:op-queued"));
        return {
          success:
            "Offline: saved on this device and queued to sync when the connection returns.",
        };
      }

      try {
        return await serverAction(prev, formData);
      } catch {
        // The network dropped mid-request. Queue instead of losing the entry.
        const op = buildOp(formData);
        if (!op) return { error: "The request failed. Please try again." };
        await enqueueOp(op.type, op.payload);
        window.dispatchEvent(new Event("opht:op-queued"));
        return {
          success:
            "The connection dropped: saved on this device and queued to sync.",
        };
      }
    },
    {} as ActionState,
  );
}
