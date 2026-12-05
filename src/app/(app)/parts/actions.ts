"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { parts } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const partSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  partNumber: z.string().trim().min(1, "Part number is required").max(120),
  manufacturer: z.string().trim().max(200).optional(),
  unitCost: z.coerce
    .number()
    .min(0, "Cost cannot be negative")
    .max(1_000_000)
    .optional()
    .or(z.literal("")),
  minStock: z.coerce
    .number()
    .int("Whole numbers only")
    .min(0, "Minimum stock cannot be negative")
    .max(1_000_000),
  notes: z.string().trim().max(2000).optional(),
});

export async function createPart(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = partSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [existing] = await db
    .select({ id: parts.id })
    .from(parts)
    .where(eq(parts.partNumber, data.partNumber))
    .limit(1);
  if (existing) {
    return { error: "A part with this part number already exists." };
  }

  const [created] = await db
    .insert(parts)
    .values({
      name: data.name,
      partNumber: data.partNumber,
      manufacturer: data.manufacturer || null,
      unitCostUsd:
        data.unitCost === "" || data.unitCost === undefined
          ? null
          : data.unitCost.toFixed(2),
      minStock: data.minStock,
      notes: data.notes || null,
    })
    .returning({ id: parts.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "parts",
    entityId: created.id,
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/parts");
  return { success: "Part added to the catalog." };
}

const updateSchema = partSchema.extend({ id: z.string().uuid() });

export async function updatePart(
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
    .from(parts)
    .where(eq(parts.id, id))
    .limit(1);
  if (!before) return { error: "Part not found." };

  const [duplicate] = await db
    .select({ id: parts.id })
    .from(parts)
    .where(eq(parts.partNumber, data.partNumber))
    .limit(1);
  if (duplicate && duplicate.id !== id) {
    return { error: "A part with this part number already exists." };
  }

  await db
    .update(parts)
    .set({
      name: data.name,
      partNumber: data.partNumber,
      manufacturer: data.manufacturer || null,
      unitCostUsd:
        data.unitCost === "" || data.unitCost === undefined
          ? null
          : data.unitCost.toFixed(2),
      minStock: data.minStock,
      notes: data.notes || null,
      updatedAt: new Date(),
    })
    .where(eq(parts.id, id));

  await recordAudit({
    actor: user,
    action: "update",
    entity: "parts",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/parts");
  revalidatePath(`/parts/${id}/edit`);
  return { success: "Part saved." };
}
