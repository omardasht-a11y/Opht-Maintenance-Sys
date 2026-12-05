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
import type { ActionState } from "@/lib/form-state";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .optional()
  .or(z.literal(""));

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
    if (error instanceof Error && error.message.includes("unique")) {
      return {
        error: "A device with this serial number already exists for this model.",
      };
    }
    throw error;
  }
}

export async function updateDevice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const id = z.string().uuid().parse(formData.get("id"));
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
    if (error instanceof Error && error.message.includes("unique")) {
      return {
        error: "A device with this serial number already exists for this model.",
      };
    }
    throw error;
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
