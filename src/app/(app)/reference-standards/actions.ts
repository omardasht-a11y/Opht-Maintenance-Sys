"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { referenceStandards } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const standardSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  serialNumber: z.string().trim().max(120).optional(),
  certificateNumber: z
    .string()
    .trim()
    .min(1, "Certificate number is required")
    .max(120),
  certificateExpiry: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry must be a date (YYYY-MM-DD)"),
  notes: z.string().trim().max(2000).optional(),
});

export async function createReferenceStandard(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = standardSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [created] = await db
    .insert(referenceStandards)
    .values({
      name: data.name,
      serialNumber: data.serialNumber || null,
      certificateNumber: data.certificateNumber,
      certificateExpiry: data.certificateExpiry,
      notes: data.notes || null,
    })
    .returning({ id: referenceStandards.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "reference_standards",
    entityId: created.id,
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/reference-standards");
  return { success: "Reference standard added." };
}

const updateSchema = standardSchema.extend({ id: z.string().uuid() });

export async function updateReferenceStandard(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, ...data } = parsed.data;

  const [before] = await db
    .select()
    .from(referenceStandards)
    .where(eq(referenceStandards.id, id))
    .limit(1);
  if (!before) return { error: "Reference standard not found." };

  await db
    .update(referenceStandards)
    .set({
      name: data.name,
      serialNumber: data.serialNumber || null,
      certificateNumber: data.certificateNumber,
      certificateExpiry: data.certificateExpiry,
      notes: data.notes || null,
      updatedAt: new Date(),
    })
    .where(eq(referenceStandards.id, id));

  await recordAudit({
    actor: user,
    action: "update",
    entity: "reference_standards",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/reference-standards");
  revalidatePath(`/reference-standards/${id}/edit`);
  return { success: "Reference standard saved." };
}
