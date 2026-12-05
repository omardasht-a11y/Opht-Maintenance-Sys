"use server";

import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  pmSchedules,
  pmPlans,
  pmTemplates,
  devices,
  deviceModels,
  workOrders,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { nextWorkOrderNumber } from "@/lib/wo-number";
import { todayIso } from "@/lib/pm";
import { DomainError, mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const generateSchema = z.object({
  scheduleId: z.string().uuid(),
});

export async function generatePmWorkOrder(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = generateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const [row] = await db
    .select({
      scheduleId: pmSchedules.id,
      dueDate: pmSchedules.dueDate,
      workOrderId: pmSchedules.workOrderId,
      deviceId: pmSchedules.deviceId,
      deviceStatus: devices.status,
      planActive: pmPlans.active,
      templateName: pmTemplates.name,
      templateVersion: pmTemplates.version,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
    })
    .from(pmSchedules)
    .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
    .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
    .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .where(eq(pmSchedules.id, parsed.data.scheduleId))
    .limit(1);

  if (!row) return { error: "Schedule not found." };
  if (row.workOrderId) {
    return { error: "This occurrence already has a work order." };
  }
  if (!row.planActive) {
    return { error: "The plan for this schedule is inactive." };
  }
  if (row.deviceStatus !== "in_service") {
    return {
      error: "The device is not in service; no work order can be generated.",
    };
  }
  if (row.dueDate > todayIso()) {
    return { error: "This occurrence is not due yet." };
  }

  let generated: { id: string; number: string };
  try {
    generated = await db.transaction(async (tx) => {
      const number = await nextWorkOrderNumber(tx);
      const [created] = await tx
        .insert(workOrders)
        .values({
          number,
          deviceId: row.deviceId,
          type: "preventive",
          faultReport: `Preventive maintenance: ${row.templateName} (v${row.templateVersion}) for ${row.manufacturer} ${row.model}, due ${row.dueDate}.`,
          priority: "normal",
          status: "open",
        })
        .returning({ id: workOrders.id });

      const claimed = await tx
        .update(pmSchedules)
        .set({ workOrderId: created.id, updatedAt: new Date() })
        .where(
          and(
            eq(pmSchedules.id, row.scheduleId),
            isNull(pmSchedules.workOrderId),
          ),
        )
        .returning({ id: pmSchedules.id });

      if (claimed.length === 0) {
        throw new DomainError("This occurrence already has a work order.");
      }

      return { id: created.id, number };
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "work_orders",
    entityId: generated.id,
    newValues: {
      number: generated.number,
      type: "preventive",
      scheduleId: row.scheduleId,
    },
    ipAddress: await clientIp(),
  });

  revalidatePath("/pm");
  revalidatePath("/work-orders");
  return { success: `Work order ${generated.number} generated.` };
}
