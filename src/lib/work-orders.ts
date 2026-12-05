import type { WorkOrderStatus, WorkOrderPriority } from "@/db/schema";

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: "Open",
  assigned: "Assigned",
  in_progress: "In progress",
  awaiting_parts: "Awaiting parts",
  resolved: "Resolved",
  closed: "Closed",
  invoiced: "Invoiced",
};

export const WORK_ORDER_PRIORITY_LABELS: Record<WorkOrderPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

/**
 * Allowed status transitions. The lifecycle from the system plan:
 * open → assigned → in progress → (awaiting parts ↔ in progress) → resolved
 * → closed → invoiced. Resolved work can be reopened to in progress.
 */
const TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  open: ["assigned", "in_progress"],
  assigned: ["in_progress", "open"],
  in_progress: ["awaiting_parts", "resolved"],
  awaiting_parts: ["in_progress", "resolved"],
  resolved: ["closed", "in_progress"],
  closed: ["invoiced"],
  invoiced: [],
};

export function canTransition(
  from: WorkOrderStatus,
  to: WorkOrderStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function nextStatuses(from: WorkOrderStatus): WorkOrderStatus[] {
  return TRANSITIONS[from];
}
