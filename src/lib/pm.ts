import type { PmResult } from "@/db/schema";

/**
 * PM schedule status is derived, never stored: it follows from the due date
 * and whether a work order exists and where that work order stands. A stored
 * status would go stale overnight; this cannot.
 */
export type PmScheduleStatus =
  | "scheduled"
  | "due"
  | "overdue"
  | "in_progress"
  | "completed";

export function deriveScheduleStatus(input: {
  dueDate: string; // YYYY-MM-DD
  workOrderStatus: string | null;
}): PmScheduleStatus {
  if (input.workOrderStatus) {
    return input.workOrderStatus === "closed" || input.workOrderStatus === "invoiced"
      ? "completed"
      : "in_progress";
  }
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  if (input.dueDate < todayStr) return "overdue";
  if (input.dueDate === todayStr) return "due";
  return "scheduled";
}

export const PM_SCHEDULE_STATUS_LABELS: Record<PmScheduleStatus, string> = {
  scheduled: "Scheduled",
  due: "Due",
  overdue: "Overdue",
  in_progress: "In progress",
  completed: "Completed",
};

export const PM_RESULT_LABELS: Record<PmResult, string> = {
  pass: "Pass",
  fail: "Fail",
  na: "N/A",
};

export function nextDueDate(from: Date, intervalDays: number): string {
  const d = new Date(from.getTime());
  d.setUTCDate(d.getUTCDate() + intervalDays);
  return d.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
