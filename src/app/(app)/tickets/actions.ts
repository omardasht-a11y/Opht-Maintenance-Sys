"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  deviceModels,
  devices,
  sites,
  tickets,
  ticketEvents,
  ticketStatusEnum,
  users,
  workOrders,
  workOrderPriorityEnum,
} from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requireStaffUser } from "@/lib/session";
import { canTransition, TICKET_STATUS_LABELS } from "@/lib/tickets";
import { emailClientTicketStatus } from "@/lib/ticket-emails";
import { nextWorkOrderNumber } from "@/lib/wo-number";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const commentSchema = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(1, "Comment cannot be empty").max(5000),
});

export async function addTicketComment(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireStaffUser();

  const parsed = commentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [ticket] = await db
    .select()
    .from(tickets)
    .where(eq(tickets.id, parsed.data.ticketId))
    .limit(1);
  if (!ticket) return { error: "Ticket not found." };

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    authorUserId: user.id,
    eventType: "comment",
    body: parsed.data.body,
  });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "ticket_event",
    entityId: ticket.id,
    newValues: scrub({ eventType: "comment", body: parsed.data.body }),
    ipAddress: await clientIp(),
  });

  revalidatePath(`/tickets/${ticket.id}`);
  return { success: "Comment added." };
}

const statusSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(ticketStatusEnum.enumValues),
});

export async function changeTicketStatus(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireStaffUser();

  const parsed = statusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [ticket] = await db
    .select()
    .from(tickets)
    .where(eq(tickets.id, parsed.data.ticketId))
    .limit(1);
  if (!ticket) return { error: "Ticket not found." };

  const to = parsed.data.status;
  if (to === ticket.status) {
    return { error: "Ticket is already in that status." };
  }
  if (!canTransition(ticket.status, to)) {
    return {
      error: `Cannot move a ticket from "${TICKET_STATUS_LABELS[ticket.status]}" to "${TICKET_STATUS_LABELS[to]}".`,
    };
  }

  await db
    .update(tickets)
    .set({ status: to, updatedAt: new Date() })
    .where(eq(tickets.id, ticket.id));

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    authorUserId: user.id,
    eventType: "status_change",
    body: `Status changed to ${TICKET_STATUS_LABELS[to]}.`,
    oldStatus: ticket.status,
    newStatus: to,
  });

  await recordAudit({
    actor: user,
    action: "status_change",
    entity: "ticket",
    entityId: ticket.id,
    oldValues: { status: ticket.status },
    newValues: { status: to },
    ipAddress: await clientIp(),
  });

  // Notify the client user who reported the ticket (best-effort).
  const [reporter] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, ticket.clientUserId))
    .limit(1);
  if (reporter) {
    await emailClientTicketStatus({
      to: reporter.email,
      ticketNumber: ticket.number,
      title: ticket.title,
      newStatus: TICKET_STATUS_LABELS[to],
    });
  }

  revalidatePath(`/tickets/${ticket.id}`);
  return { success: `Ticket moved to ${TICKET_STATUS_LABELS[to]}.` };
}

const convertSchema = z.object({
  ticketId: z.string().uuid(),
  deviceId: z.string().uuid("Device is required"),
  priority: z.enum(workOrderPriorityEnum.enumValues),
  faultReport: z.string().trim().min(1, "Fault report is required").max(5000),
});

/**
 * Converts a portal ticket into a work order. Both records are linked in
 * both directions (ticket.workOrderId and workOrders.ticketId) and the
 * ticket moves to in_progress. Resolving or closing the work order later
 * mirrors onto the ticket (see work-orders/actions.ts).
 */
export async function convertTicketToWorkOrder(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireStaffUser();

  const parsed = convertSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [ticket] = await db
    .select()
    .from(tickets)
    .where(eq(tickets.id, parsed.data.ticketId))
    .limit(1);
  if (!ticket) return { error: "Ticket not found." };
  if (ticket.workOrderId) {
    return { error: "This ticket has already been converted into a work order." };
  }

  const number = await nextWorkOrderNumber();
  const [wo] = await db
    .insert(workOrders)
    .values({
      number,
      deviceId: parsed.data.deviceId,
      ticketId: ticket.id,
      faultReport: parsed.data.faultReport,
      priority: parsed.data.priority,
      status: "open",
    })
    .returning({ id: workOrders.id, number: workOrders.number });

  await db
    .update(tickets)
    .set({ workOrderId: wo.id, status: "in_progress", updatedAt: new Date() })
    .where(eq(tickets.id, ticket.id));

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    authorUserId: user.id,
    eventType: "conversion",
    body: `Converted into work order ${wo.number}.`,
  });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "work_order",
    entityId: wo.id,
    newValues: scrub({ number: wo.number, fromTicket: ticket.number }),
    ipAddress: await clientIp(),
  });

  // Notify the reporter that work has started (best-effort).
  const [reporter] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, ticket.clientUserId))
    .limit(1);
  if (reporter) {
    await emailClientTicketStatus({
      to: reporter.email,
      ticketNumber: ticket.number,
      title: ticket.title,
      newStatus: "In progress",
      note: `A work order (${wo.number}) was created for this ticket.`,
    });
  }

  revalidatePath(`/tickets/${ticket.id}`);
  return { success: `Work order ${wo.number} created.` };
}

/** Devices of the ticket's client, for the convert form's device picker. */
export async function ticketDeviceOptions(clientId: string) {
  await requireStaffUser();
  return db
    .select({
      id: devices.id,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(sites.clientId, clientId))
    .orderBy(devices.serialNumber);
}
