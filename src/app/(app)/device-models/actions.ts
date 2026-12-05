"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { deviceModels, deviceCategoryEnum } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { isUuid, mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

const modelSchema = z.object({
  manufacturer: z.string().trim().min(1, "Manufacturer is required").max(120),
  model: z.string().trim().min(1, "Model is required").max(120),
  category: z.enum(deviceCategoryEnum.enumValues),
  notes: z.string().trim().max(4000).optional(),
});

async function clientIp(): Promise<string | null> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

export async function createDeviceModel(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = modelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  try {
    const [created] = await db
      .insert(deviceModels)
      .values({
        manufacturer: data.manufacturer,
        model: data.model,
        category: data.category,
        notes: data.notes || null,
      })
      .returning({ id: deviceModels.id });

    await recordAudit({
      actor: user,
      action: "create",
      entity: "device_models",
      entityId: created.id,
      newValues: scrub(data),
      ipAddress: await clientIp(),
    });

    revalidatePath("/device-models");
    return { success: `Model "${data.manufacturer} ${data.model}" created.` };
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "This manufacturer + model combination already exists.",
      }),
    };
  }
}

export async function updateDeviceModel(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const rawId = formData.get("id");
  if (!isUuid(rawId)) return { error: "Invalid device model ID." };
  const id = rawId;
  const parsed = modelSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [before] = await db
    .select()
    .from(deviceModels)
    .where(eq(deviceModels.id, id))
    .limit(1);
  if (!before) return { error: "Device model not found." };

  try {
    await db
      .update(deviceModels)
      .set({
        manufacturer: data.manufacturer,
        model: data.model,
        category: data.category,
        notes: data.notes || null,
        updatedAt: new Date(),
      })
      .where(eq(deviceModels.id, id));
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "This manufacturer + model combination already exists.",
      }),
    };
  }

  await recordAudit({
    actor: user,
    action: "update",
    entity: "device_models",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/device-models");
  return { success: "Device model updated." };
}
