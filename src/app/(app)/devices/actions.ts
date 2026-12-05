"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  devices,
  deviceStatusEnum,
} from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { isUuid, mapActionError, optionalIsoDateSchema } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

const dateString = optionalIsoDateSchema;

const deviceSchema = z.object({
  modelId: z.string().uuid("Choose a device model"),
  siteId: z.string().uuid("Choose a site"),
  serialNumber: z.string().trim().min(1, "Serial number is required").max(120),
  status: z.enum(deviceStatusEnum.enumValues),
  installationDate: dateString,
  warrantyUntil: dateString,
  notes: z.string().trim().max(4000).optional(),
});

async function clientIp(): Promise<string | null> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

export async function createDevice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = deviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  try {
    const [created] = await db
      .insert(devices)
      .values({
        modelId: data.modelId,
        siteId: data.siteId,
        serialNumber: data.serialNumber,
        status: data.status,
        installationDate: data.installationDate || null,
        warrantyUntil: data.warrantyUntil || null,
        notes: data.notes || null,
      })
      .returning({ id: devices.id });

    await recordAudit({
      actor: user,
      action: "create",
      entity: "devices",
      entityId: created.id,
      newValues: scrub(data),
      ipAddress: await clientIp(),
    });

    revalidatePath("/devices");
    return { success: "Device registered." };
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "A device with this serial number already exists for this model.",
        foreignKey: "Selected device model or site does not exist.",
      }),
    };
  }
}

export async function updateDevice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const rawId = formData.get("id");
  if (!isUuid(rawId)) return { error: "Invalid device ID." };
  const id = rawId;
  const parsed = deviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [before] = await db
    .select()
    .from(devices)
    .where(eq(devices.id, id))
    .limit(1);
  if (!before) return { error: "Device not found." };

  const statusChanged = before.status !== data.status;

  try {
    await db
      .update(devices)
      .set({
        modelId: data.modelId,
        siteId: data.siteId,
        serialNumber: data.serialNumber,
        status: data.status,
        installationDate: data.installationDate || null,
        warrantyUntil: data.warrantyUntil || null,
        notes: data.notes || null,
        updatedAt: new Date(),
      })
      .where(eq(devices.id, id));
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "A device with this serial number already exists for this model.",
        foreignKey: "Selected device model or site does not exist.",
      }),
    };
  }

  await recordAudit({
    actor: user,
    action: statusChanged ? "status_change" : "update",
    entity: "devices",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/devices");
  return { success: "Device updated." };
}
