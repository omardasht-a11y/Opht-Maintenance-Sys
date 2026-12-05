"use server";

import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  users,
  devices,
  parts,
  workOrders,
  workOrderEvents,
  workOrderParts,
  workOrderStatusEnum,
  workOrderPriorityEnum,
  pmSchedules,
  pmPlans,
  pmTemplates,
  pmTemplateItems,
  pmChecklistResults,
  tickets,
  ticketEvents,
  type WorkOrderStatus,
} from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission, requireUser } from "@/lib/session";
import { canTransition } from "@/lib/work-orders";
import { TICKET_STATUS_LABELS } from "@/lib/tickets";
import { emailClientTicketStatus } from "@/lib/ticket-emails";
import { nextWorkOrderNumber } from "@/lib/wo-number";
import { nextDueDate } from "@/lib/pm";
import { recordStockMovement } from "@/lib/stock";
import { sendEmail } from "@/lib/email";
import { WORK_ORDER_STATUS_LABELS } from "@/lib/work-orders";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

async function addEvent(input: {
  workOrderId: string;
  actorId: string;
  eventType: "status_change" | "note" | "time_entry" | "part_added" | "assignment" | "checklist";
  fromStatus?: WorkOrderStatus | null;
  toStatus?: WorkOrderStatus | null;
  note?: string | null;
  minutes?: number | null;
}) {
  await db.insert(workOrderEvents).values({
    workOrderId: input.workOrderId,
    eventType: input.eventType,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    note: input.note ?? null,
    minutes: input.minutes ?? null,
    actorUserId: input.actorId,
  });
}

// Number of required checklist items of the work order's PM template that
// have no recorded result yet. Zero when the work order is not preventive.
async function missingRequiredItems(workOrderId: string): Promise<number> {
  const [schedule] = await db
    .select({ planId: pmSchedules.planId })
    .from(pmSchedules)
    .where(eq(pmSchedules.workOrderId, workOrderId))
    .limit(1);
  if (!schedule) return 0;

  const [plan] = await db
    .select({ templateId: pmPlans.templateId })
    .from(pmPlans)
    .where(eq(pmPlans.id, schedule.planId))
    .limit(1);
  if (!plan) return 0;

  const requiredItems = await db
    .select({ itemText: pmTemplateItems.itemText })
    .from(pmTemplateItems)
    .where(
      and(
        eq(pmTemplateItems.templateId, plan.templateId),
        eq(pmTemplateItems.required, true),
      ),
    );
  if (requiredItems.length === 0) return 0;

  const results = await db
    .select({ itemText: pmChecklistResults.itemText })
    .from(pmChecklistResults)
    .where(eq(pmChecklistResults.workOrderId, workOrderId));
  const recorded = new Set(results.map((r) => r.itemText));
  return requiredItems.filter((item) => !recorded.has(item.itemText)).length;
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

const createSchema = z.object({
  deviceId: z.string().uuid("Choose a device"),
  faultReport: z.string().trim().min(1, "Fault report is required").max(8000),
  priority: z.enum(workOrderPriorityEnum.enumValues),
});

export async function createWorkOrder(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [device] = await db
    .select({ id: devices.id })
    .from(devices)
    .where(eq(devices.id, data.deviceId))
    .limit(1);
  if (!device) return { error: "Device not found." };

  // Sequential, race-safe work order number from the settings counter.
  const number = await nextWorkOrderNumber();

  const [created] = await db
    .insert(workOrders)
    .values({
      number,
      deviceId: data.deviceId,
      faultReport: data.faultReport,
      priority: data.priority,
    })
    .returning({ id: workOrders.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "work_orders",
    entityId: created.id,
    newValues: { number, ...scrub(data) },
    ipAddress: await clientIp(),
  });

  revalidatePath("/work-orders");
  return { success: `Work order ${number} created.` };
}

// ---------------------------------------------------------------------------
// Assign
// ---------------------------------------------------------------------------

const assignSchema = z.object({
  id: z.string().uuid(),
  technicianId: z.string().uuid("Choose a technician"),
});

export async function assignWorkOrder(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = assignSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, technicianId } = parsed.data;

  const [wo] = await db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, id))
    .limit(1);
  if (!wo) return { error: "Work order not found." };
  if (wo.status === "closed" || wo.status === "invoiced") {
    return { error: "Closed work orders cannot be reassigned." };
  }

  const [technician] = await db
    .select()
    .from(users)
    .where(eq(users.id, technicianId))
    .limit(1);
  if (!technician || technician.role !== "technician" || !technician.active) {
    return { error: "Selected user is not an active technician." };
  }

  await db
    .update(workOrders)
    .set({ assignedTechnicianId: technicianId, updatedAt: new Date() })
    .where(eq(workOrders.id, id));

  await addEvent({
    workOrderId: id,
    actorId: user.id,
    eventType: "assignment",
    note: `Assigned to ${technician.name}`,
  });

  await recordAudit({
    actor: user,
    action: "update",
    entity: "work_orders",
    entityId: id,
    oldValues: { assignedTechnicianId: wo.assignedTechnicianId },
    newValues: { assignedTechnicianId: technicianId },
    ipAddress: await clientIp(),
  });

  await sendEmail({
    to: technician.email,
    subject: `Work order ${wo.number} assigned to you`,
    text: `You have been assigned work order ${wo.number}. Fault report: ${wo.faultReport.slice(0, 500)}`,
  });

  revalidatePath(`/work-orders/${id}`);
  return { success: `Assigned to ${technician.name}.` };
}

// ---------------------------------------------------------------------------
// Status changes
// ---------------------------------------------------------------------------

const statusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(workOrderStatusEnum.enumValues),
  note: z.string().trim().max(4000).optional(),
});

export async function changeWorkOrderStatus(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = statusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, status: toStatus } = parsed.data;

  const [wo] = await db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, id))
    .limit(1);
  if (!wo) return { error: "Work order not found." };

  if (!canTransition(wo.status, toStatus)) {
    return {
      error: `Cannot move from ${WORK_ORDER_STATUS_LABELS[wo.status]} to ${WORK_ORDER_STATUS_LABELS[toStatus]}.`,
    };
  }

  // A preventive work order cannot be resolved until every required
  // checklist item has a recorded result.
  if (wo.type === "preventive" && toStatus === "resolved") {
    const missing = await missingRequiredItems(id);
    if (missing > 0) {
      return {
        error: `Cannot resolve: ${missing} required checklist item(s) have no result. Complete the checklist first.`,
      };
    }
  }

  await db
    .update(workOrders)
    .set({
      status: toStatus,
      closedAt: toStatus === "closed" ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(workOrders.id, id));

  // Recurrence: closing a preventive work order completes its schedule and
  // books the next occurrence one interval from today.
  if (wo.type === "preventive" && toStatus === "closed") {
    const [schedule] = await db
      .select({
        id: pmSchedules.id,
        planId: pmSchedules.planId,
        completedAt: pmSchedules.completedAt,
      })
      .from(pmSchedules)
      .where(eq(pmSchedules.workOrderId, id))
      .limit(1);
    if (schedule && !schedule.completedAt) {
      const [plan] = await db
        .select({
          intervalDays: pmPlans.intervalDays,
          active: pmPlans.active,
        })
        .from(pmPlans)
        .where(eq(pmPlans.id, schedule.planId))
        .limit(1);

      await db
        .update(pmSchedules)
        .set({ completedAt: new Date(), updatedAt: new Date() })
        .where(eq(pmSchedules.id, schedule.id));

      if (plan?.active) {
        const dueDate = nextDueDate(new Date(), plan.intervalDays);
        await db.insert(pmSchedules).values({
          deviceId: wo.deviceId,
          planId: schedule.planId,
          dueDate,
        });
        await recordAudit({
          actor: user,
          action: "create",
          entity: "pm_schedules",
          entityId: schedule.id,
          newValues: { planId: schedule.planId, dueDate, origin: "recurrence" },
          source: "system",
        });
      }
    }
  }

  await addEvent({
    workOrderId: id,
    actorId: user.id,
    eventType: "status_change",
    fromStatus: wo.status,
    toStatus,
    note: parsed.data.note ?? null,
  });

  await recordAudit({
    actor: user,
    action: "status_change",
    entity: "work_orders",
    entityId: id,
    oldValues: { status: wo.status },
    newValues: { status: toStatus },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/work-orders/${id}`);

  // Mirror the outcome onto the client portal ticket, when this work order
  // came from one: resolved work order resolves the ticket, closed closes it.
  if (wo.ticketId && (toStatus === "resolved" || toStatus === "closed")) {
    const [ticket] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, wo.ticketId))
      .limit(1);
    if (
      ticket &&
      ticket.status !== toStatus &&
      canTransition(ticket.status, toStatus)
    ) {
      await db
        .update(tickets)
        .set({ status: toStatus, updatedAt: new Date() })
        .where(eq(tickets.id, ticket.id));
      await db.insert(ticketEvents).values({
        ticketId: ticket.id,
        authorUserId: user.id,
        eventType: "status_change",
        oldStatus: ticket.status,
        newStatus: toStatus,
        body:
          toStatus === "resolved"
            ? `Work order ${wo.number} was resolved.`
            : `Work order ${wo.number} was closed.`,
      });
      const [clientUser] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, ticket.clientUserId))
        .limit(1);
      if (clientUser) {
        await emailClientTicketStatus({
          to: clientUser.email,
          ticketNumber: ticket.number,
          title: ticket.title,
          newStatus: TICKET_STATUS_LABELS[toStatus],
          note:
            toStatus === "resolved"
              ? `Work order ${wo.number} was resolved. Please confirm in the portal.`
              : `Work order ${wo.number} was closed.`,
        });
      }
      revalidatePath(`/tickets/${ticket.id}`);
    }
  }

  if (
    wo.assignedTechnicianId &&
    (toStatus === "resolved" || toStatus === "closed")
  ) {
    const [technician] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, wo.assignedTechnicianId))
      .limit(1);
    if (technician) {
      await sendEmail({
        to: technician.email,
        subject: `Work order ${wo.number} ${WORK_ORDER_STATUS_LABELS[toStatus]}`,
        text: `Work order ${wo.number} is now ${WORK_ORDER_STATUS_LABELS[toStatus]}.`,
      });
    }
  }

  revalidatePath(`/work-orders/${id}`);
  return {
    success: `Status changed to ${WORK_ORDER_STATUS_LABELS[toStatus]}.`,
  };
}

// ---------------------------------------------------------------------------
// Notes, time entries, parts
// ---------------------------------------------------------------------------

const noteSchema = z.object({
  id: z.string().uuid(),
  note: z.string().trim().min(1, "Note is required").max(4000),
});

export async function addWorkOrderNote(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser(); // any internal role can comment
  const parsed = noteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [wo] = await db
    .select({ id: workOrders.id })
    .from(workOrders)
    .where(eq(workOrders.id, parsed.data.id))
    .limit(1);
  if (!wo) return { error: "Work order not found." };

  await addEvent({
    workOrderId: parsed.data.id,
    actorId: user.id,
    eventType: "note",
    note: parsed.data.note,
  });

  revalidatePath(`/work-orders/${parsed.data.id}`);
  return { success: "Note added." };
}

const timeSchema = z.object({
  id: z.string().uuid(),
  minutes: z.coerce
    .number()
    .int("Whole minutes only")
    .min(1, "At least 1 minute")
    .max(24 * 60),
  note: z.string().trim().max(2000).optional(),
});

export async function addWorkOrderTime(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = timeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [wo] = await db
    .select({ id: workOrders.id })
    .from(workOrders)
    .where(eq(workOrders.id, parsed.data.id))
    .limit(1);
  if (!wo) return { error: "Work order not found." };

  await addEvent({
    workOrderId: parsed.data.id,
    actorId: user.id,
    eventType: "time_entry",
    minutes: parsed.data.minutes,
    note: parsed.data.note ?? null,
  });

  revalidatePath(`/work-orders/${parsed.data.id}`);
  return { success: "Time entry added." };
}

const partSchema = z.object({
  id: z.string().uuid(),
  partName: z.string().trim().min(1, "Part name is required").max(200),
  quantity: z.coerce.number().int().min(1, "Quantity at least 1").max(10000),
  unitCost: z.coerce
    .number()
    .min(0, "Cost cannot be negative")
    .max(1_000_000),
  // Optional catalog link; when set with a location, stock is consumed.
  partId: z.string().uuid().optional().or(z.literal("")),
  locationId: z.string().uuid().optional().or(z.literal("")),
});

export async function addWorkOrderPart(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");
  const parsed = partSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, partName, quantity, unitCost, partId, locationId } = parsed.data;

  const [wo] = await db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, id))
    .limit(1);
  if (!wo) return { error: "Work order not found." };
  if (wo.status === "closed" || wo.status === "invoiced") {
    return { error: "Parts cannot be added to a closed work order." };
  }

  // Catalog link: the line must point at a real part; consumption happens
  // from the chosen location so the ledger and stock levels stay in step.
  let catalogPartName: string | null = null;
  if (partId) {
    const [part] = await db
      .select({ id: parts.id, name: parts.name })
      .from(parts)
      .where(eq(parts.id, partId))
      .limit(1);
    if (!part) return { error: "Catalog part not found." };
    catalogPartName = part.name;
  }

  await db.insert(workOrderParts).values({
    workOrderId: id,
    partName,
    partId: partId || null,
    quantity,
    unitCostUsd: unitCost.toFixed(2),
    actorUserId: user.id,
  });

  if (partId && locationId) {
    try {
      const { resultingQuantity } = await recordStockMovement({
        partId,
        locationId,
        type: "consumption",
        quantity,
        workOrderId: id,
        note: `Consumed by work order`,
        actorUserId: user.id,
      });

      await recordAudit({
        actor: user,
        action: "create",
        entity: "stock_movements",
        entityId: partId,
        newValues: {
          type: "consumption",
          quantity,
          resultingQuantity,
          workOrderId: id,
          origin: "work_order_part",
        },
        ipAddress: await clientIp(),
      });
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "The part was added but stock could not be consumed.",
      };
    }
  }

  await addEvent({
    workOrderId: id,
    actorId: user.id,
    eventType: "part_added",
    note: `${quantity} × ${partName} @ ${unitCost.toFixed(2)} USD${partId && locationId ? " (stock consumed)" : ""}`,
  });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "work_order_parts",
    entityId: id,
    newValues: {
      partName,
      catalogPartName,
      quantity,
      unitCostUsd: unitCost.toFixed(2),
      stockConsumed: Boolean(partId && locationId),
    },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/work-orders/${id}`);
  return { success: "Part added." };
}

// ---------------------------------------------------------------------------
// PM checklist (preventive work orders)
// ---------------------------------------------------------------------------

const checklistResultSchema = z.object({
  itemText: z.string().min(1).max(500),
  result: z.enum(["pass", "fail", "na"]),
  note: z.string().trim().max(2000).optional(),
});

const checklistSchema = z.object({
  id: z.string().uuid(),
  results: z.string().min(1),
});

export async function submitPmChecklist(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser(); // any internal role records; the actor is stored per result

  const parsed = checklistSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id } = parsed.data;

  let submitted: unknown;
  try {
    submitted = JSON.parse(parsed.data.results);
  } catch {
    return { error: "Checklist results could not be read." };
  }
  const resultsParsed = z
    .array(checklistResultSchema)
    .min(1, "Record at least one result")
    .safeParse(submitted);
  if (!resultsParsed.success) {
    return {
      error: resultsParsed.error.issues[0]?.message ?? "Invalid checklist results",
    };
  }
  const submittedResults = resultsParsed.data;

  const [wo] = await db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, id))
    .limit(1);
  if (!wo) return { error: "Work order not found." };
  if (wo.type !== "preventive") {
    return { error: "Checklists belong to preventive work orders." };
  }
  if (wo.status === "closed" || wo.status === "invoiced") {
    return { error: "This work order is closed; results can no longer change." };
  }

  // Resolve the schedule → plan → template and validate the submission
  // against the template's current items.
  const [schedule] = await db
    .select({ planId: pmSchedules.planId })
    .from(pmSchedules)
    .where(eq(pmSchedules.workOrderId, id))
    .limit(1);
  if (!schedule) return { error: "PM schedule not found for this work order." };

  const [plan] = await db
    .select({ templateId: pmPlans.templateId })
    .from(pmPlans)
    .where(eq(pmPlans.id, schedule.planId))
    .limit(1);
  if (!plan) return { error: "PM plan not found." };

  const [template] = await db
    .select({ id: pmTemplates.id, version: pmTemplates.version })
    .from(pmTemplates)
    .where(eq(pmTemplates.id, plan.templateId))
    .limit(1);
  if (!template) return { error: "PM template not found." };

  const templateItems = await db
    .select()
    .from(pmTemplateItems)
    .where(eq(pmTemplateItems.templateId, template.id));
  const itemsByText = new Map(templateItems.map((item) => [item.itemText, item]));

  for (const result of submittedResults) {
    const item = itemsByText.get(result.itemText);
    if (!item) {
      return { error: `Checklist item no longer exists in the template: ${result.itemText}` };
    }
  }
  const submittedTexts = new Set(submittedResults.map((r) => r.itemText));
  const missingRequired = templateItems.filter(
    (item) => item.required && !submittedTexts.has(item.itemText),
  );
  if (missingRequired.length > 0) {
    return {
      error: `${missingRequired.length} required item(s) missing a result.`,
    };
  }

  await db
    .delete(pmChecklistResults)
    .where(eq(pmChecklistResults.workOrderId, id));
  await db.insert(pmChecklistResults).values(
    submittedResults.map((result) => ({
      workOrderId: id,
      templateId: template.id,
      templateVersion: template.version,
      itemText: result.itemText,
      required: itemsByText.get(result.itemText)?.required ?? true,
      result: result.result,
      note: result.note || null,
      actorUserId: user.id,
    })),
  );

  const passCount = submittedResults.filter((r) => r.result === "pass").length;
  const failCount = submittedResults.filter((r) => r.result === "fail").length;
  await addEvent({
    workOrderId: id,
    actorId: user.id,
    eventType: "checklist",
    note: `Checklist recorded against template v${template.version}: ${passCount} pass, ${failCount} fail, ${submittedResults.length - passCount - failCount} n/a`,
  });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "pm_checklist_results",
    entityId: id,
    newValues: {
      templateVersion: template.version,
      resultCount: submittedResults.length,
    },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/work-orders/${id}`);
  return { success: "Checklist recorded." };
}

// ---------------------------------------------------------------------------
// Resolution notes
// ---------------------------------------------------------------------------

const resolutionSchema = z.object({
  id: z.string().uuid(),
  resolutionNotes: z.string().trim().max(8000),
});

export async function updateResolution(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");
  const parsed = resolutionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [wo] = await db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, parsed.data.id))
    .limit(1);
  if (!wo) return { error: "Work order not found." };

  await db
    .update(workOrders)
    .set({ resolutionNotes: parsed.data.resolutionNotes || null, updatedAt: new Date() })
    .where(eq(workOrders.id, parsed.data.id));

  await recordAudit({
    actor: user,
    action: "update",
    entity: "work_orders",
    entityId: parsed.data.id,
    oldValues: { resolutionNotes: wo.resolutionNotes },
    newValues: { resolutionNotes: parsed.data.resolutionNotes || null },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/work-orders/${parsed.data.id}`);
  return { success: "Resolution notes saved." };
}
