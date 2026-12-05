import Dexie, { type Table } from "dexie";
import type { SyncOpType } from "./ops";

/**
 * The technician's local database (IndexedDB via Dexie). Write-side only:
 * field entries land here first, the sync engine replays them to the server.
 * Reads stay on the service worker's page cache, so any work order the
 * technician opened recently is still viewable offline.
 */

export interface QueuedOp {
  clientOpId: string;
  type: SyncOpType;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError: string | null;
  lastAttemptAt: string | null;
}

/** An op the server refused, kept so the technician can see and fix it. */
export interface RejectedOp {
  clientOpId: string;
  type: SyncOpType;
  payload: Record<string, unknown>;
  error: string;
  rejectedAt: string;
}

export const OP_TYPE_LABELS: Record<SyncOpType, string> = {
  wo_status: "Status change",
  wo_note: "Note",
  wo_time: "Time entry",
  wo_part: "Part used",
  wo_checklist: "PM checklist",
};

class OphtOfflineDb extends Dexie {
  outbox!: Table<QueuedOp, string>;
  rejected!: Table<RejectedOp, string>;

  constructor() {
    super("opht-maintenance-offline");
    this.version(1).stores({
      // Index on createdAt so the outbox replays in the order it was written.
      outbox: "clientOpId, createdAt",
      rejected: "clientOpId, rejectedAt",
    });
  }
}

export const offlineDb = new OphtOfflineDb();

export async function pendingOpCount(): Promise<number> {
  return offlineDb.outbox.count();
}

export async function rejectedOpCount(): Promise<number> {
  return offlineDb.rejected.count();
}

export async function clearOfflineData(): Promise<void> {
  await Promise.all([offlineDb.outbox.clear(), offlineDb.rejected.clear()]);
}
