"use server";

import { z } from "zod";
import { eq, ne, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { laborRates } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const laborRateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  hourlyRate: z.coerce
    .number()
    .min(0, "Rate cannot be negative")
    .max(100_000),
  isDefault: z
    .union([z.literal("on"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
  active: z
    .union([z.literal("on"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
  notes: z.string().trim().max(2000).optional(),
});

/**
 * Exactly one default rate: making a rate the default clears the flag on
 * every other rate in the same transaction.
 */
async function enforceSingleDefault(preferredId: string | null) {
  await db.transaction(async (tx) => {
    if (preferredId) {
      await tx
        .update(laborRates)
        .set({ isDefault: false })
        .where(and(ne(laborRates.id, preferredId), eq(laborRates.isDefault, true)));
    }
  });
}

export async function createLaborRate(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const parsed = laborRateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [created] = await db
    .insert(laborRates)
    .values({
      name: data.name,
      hourlyRateUsd: data.hourlyRate.toFixed(2),
      isDefault: data.isDefault,
      active: data.active,
      notes: data.notes || null,
    })
    .returning({ id: laborRates.id });

  if (data.isDefault) {
    await enforceSingleDefault(created.id);
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "labor_rates",
    entityId: created.id,
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/labor-rates");
  return { success: "Labor rate added." };
}

const updateSchema = laborRateSchema.extend({ id: z.string().uuid() });

export async function updateLaborRate(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, ...data } = parsed.data;

  const [before] = await db
    .select()
    .from(laborRates)
    .where(eq(laborRates.id, id))
    .limit(1);
  if (!before) return { error: "Labor rate not found." };

  await db
    .update(laborRates)
    .set({
      name: data.name,
      hourlyRateUsd: data.hourlyRate.toFixed(2),
      isDefault: data.isDefault,
      active: data.active,
      notes: data.notes || null,
    })
    .where(eq(laborRates.id, id));

  if (data.isDefault) {
    await enforceSingleDefault(id);
  } else {
    // Never leave the table without a default: if this was the default and
    // is no longer, promote the first active rate instead.
    const [anyDefault] = await db
      .select({ id: laborRates.id })
      .from(laborRates)
      .where(eq(laborRates.isDefault, true))
      .limit(1);
    if (!anyDefault) {
      const [firstActive] = await db
        .select({ id: laborRates.id })
        .from(laborRates)
        .where(eq(laborRates.active, true))
        .limit(1);
      if (firstActive) {
        await db
          .update(laborRates)
          .set({ isDefault: true })
          .where(eq(laborRates.id, firstActive.id));
      }
    }
  }

  await recordAudit({
    actor: user,
    action: "update",
    entity: "labor_rates",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/labor-rates");
  revalidatePath(`/labor-rates/${id}/edit`);
  return { success: "Labor rate saved." };
}
