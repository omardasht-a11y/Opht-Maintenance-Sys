import type { TicketStatus } from "@/db/schema";

/**
 * Ticket lifecycle shared by the staff module and the client portal.
 *
 *  open ──→ in_progress ──→ resolved ──→ closed
 *    ↑                          │
 *    └──────────────────────────┘  (client or staff reopens)
 *
 * Conversion into a work order moves the ticket to in_progress; resolving
 * the work order resolves the ticket; closing it closes the ticket.
 */
export const TICKET_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  open: ["in_progress", "resolved", "closed"],
  in_progress: ["resolved", "closed"],
  resolved: ["closed", "open"],
  closed: ["open"],
};

export function canTransition(
  from: TicketStatus,
  to: TicketStatus,
): boolean {
  return TICKET_TRANSITIONS[from].includes(to);
}

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};

export const TICKET_PRIORITY_LABELS: Record<string, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};
