"use server";

import { z } from "zod";
import { eq, and, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  pmPlans,
  pmSchedules,
  devices,
  deviceModels,
  pmTemplates,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { nextDueDate, todayIso } from "@/lib/pm";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const planFieldsSchema = z.object({
  deviceModelId: z.string().uuid("Choose a device model"),
  templateId: z.string().uuid("Choose a PM template"),
  intervalDays: z.coerce
    .number()
    .int("Whole days only")
    .min(1, "Interval must be at least 1 day")
    .max(3650, "Interval cannot exceed 10 years"),
});

// ---------------------------------------------------------------------------
// Create: also generates the first schedule for every in-service device of
// the model, so a plan takes effect the moment it is created.
// ---------------------------------------------------------------------------

export async function createPmPlan(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = planFieldsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [model] = await db
    .select({ id: deviceModels.id })
    .from(deviceModels)
    .where(eq(deviceModels.id, data.deviceModelId))
    .limit(1);
  if (!model) return { error: "Device model not found." };

  const [template] = await db
    .select({ id: pmTemplates.id, active: pmTemplates.active })
    .from(pmTemplates)
    .where(eq(pmTemplates.id, data.templateId))
    .limit(1);
  if (!template) return { error: "PM template not found." };
  if (!template.active) {
    return { error: "Retired templates cannot be used in new plans." };
  }

  const [existing] = await db
    .select({ id: pmPlans.id })
    .from(pmPlans)
    .where(
      and(
        eq(pmPlans.deviceModelId, data.deviceModelId),
        eq(pmPlans.templateId, data.templateId),
      ),
    )
    .limit(1);
  if (existing) {
    return { error: "This model already has a plan with this template." };
  }

  const [created] = await db
    .insert(pmPlans)
    .values({
      deviceModelId: data.deviceModelId,
      templateId: data.templateId,
      intervalDays: data.intervalDays,
    })
    .returning({ id: pmPlans.id });

  const modelDevices = await db
    .select({ id: devices.id })
    .from(devices)
    .where(
      and(eq(devices.modelId, data.deviceModelId), eq(devices.status, "in_service")),
    );

  if (modelDevices.length > 0) {
    const dueDate = nextDueDate(new Date(), data.intervalDays);
    await db.insert(pmSchedules).values(
      modelDevices.map((device) => ({
        deviceId: device.id,
        planId: created.id,
        dueDate,
      })),
    );
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "pm_plans",
    entityId: created.id,
    newValues: { ...data, schedulesCreated: modelDevices.length },
    ipAddress: await clientIp(),
  });

  revalidatePath("/pm-plans");
  revalidatePath("/pm");
  return {
    success: `Plan created. ${modelDevices.length} device(s) scheduled, first due ${dueDateLabel(data.intervalDays)}.`,
  };
}

function dueDateLabel(intervalDays: number): string {
  return nextDueDate(new Date(), intervalDays);
}

// ---------------------------------------------------------------------------
// Update: interval changes reschedule every open occurrence (schedules
// without a work order and not completed). The device model is fixed after
// creation; delete the plan and create a new one to move it.
// ---------------------------------------------------------------------------

const updateSchema = planFieldsSchema.omit({ deviceModelId: true }).extend({
  id: z.string().uuid(),
  active: z.coerce.boolean(),
});

export async function updatePmPlan(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = updateSchema.safeParse({
    ...Object.fromEntries(formData),
    active: formData.get("active") === "on",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, templateId, intervalDays, active } = parsed.data;

  const [before] = await db
    .select()
    .from(pmPlans)
    .where(eq(pmPlans.id, id))
    .limit(1);
  if (!before) return { error: "Plan not found." };

  const [template] = await db
    .select({ id: pmTemplates.id, active: pmTemplates.active })
    .from(pmTemplates)
    .where(eq(pmTemplates.id, templateId))
    .limit(1);
  if (!template) return { error: "PM template not found." };
  if (!template.active && templateId !== before.templateId) {
    return { error: "Retired templates cannot be used in plans." };
  }

  const [existing] = await db
    .select({ id: pmPlans.id })
    .from(pmPlans)
    .where(
      and(
        eq(pmPlans.deviceModelId, before.deviceModelId),
        eq(pmPlans.templateId, templateId),
      ),
    )
    .limit(1);
  if (existing && existing.id !== id) {
    return { error: "This model already has a plan with this template." };
  }

  await db
    .update(pmPlans)
    .set({ templateId, intervalDays, active, updatedAt: new Date() })
    .where(eq(pmPlans.id, id));

  // Reschedule open occurrences to the new cadence.
  let rescheduled = 0;
  if (intervalDays !== before.intervalDays) {
    const dueDate = nextDueDate(new Date(), intervalDays);
    const result = await db
      .update(pmSchedules)
      .set({ dueDate, updatedAt: new Date() })
      .where(
        and(
          eq(pmSchedules.planId, id),
          isNull(pmSchedules.workOrderId),
          isNull(pmSchedules.completedAt),
          sql`${pmSchedules.dueDate} >= ${todayIso()}`,
        ),
      )
      .returning({ id: pmSchedules.id });
    rescheduled = result.length;
  }

  await recordAudit({
    actor: user,
    action: "update",
    entity: "pm_plans",
    entityId: id,
    oldValues: {
      templateId: before.templateId,
      intervalDays: before.intervalDays,
      active: before.active,
    },
    newValues: { templateId, intervalDays, active, rescheduled },
    ipAddress: await clientIp(),
  });

  revalidatePath("/pm-plans");
  revalidatePath("/pm");
  return { success: "Plan saved." };
}
