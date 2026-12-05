"use server";

import { z } from "zod";
import { eq, ne, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { laborRates } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { mapActionError } from "@/lib/db-errors";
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

  let createdId: string;
  try {
    createdId = await db.transaction(async (tx) => {
      if (data.isDefault) {
        await tx
          .update(laborRates)
          .set({ isDefault: false })
          .where(eq(laborRates.isDefault, true));
      }
      const [created] = await tx
        .insert(laborRates)
        .values({
          name: data.name,
          hourlyRateUsd: data.hourlyRate.toFixed(2),
          isDefault: data.isDefault,
          active: data.active,
          notes: data.notes || null,
        })
        .returning({ id: laborRates.id });
      return created.id;
    });
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "A labor rate with this name already exists.",
      }),
    };
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "labor_rates",
    entityId: createdId,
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

  try {
    await db.transaction(async (tx) => {
      if (data.isDefault) {
        await tx
          .update(laborRates)
          .set({ isDefault: false })
          .where(and(ne(laborRates.id, id), eq(laborRates.isDefault, true)));
      }

      await tx
        .update(laborRates)
        .set({
          name: data.name,
          hourlyRateUsd: data.hourlyRate.toFixed(2),
          isDefault: data.isDefault,
          active: data.active,
          notes: data.notes || null,
          updatedAt: new Date(),
        })
        .where(eq(laborRates.id, id));

      if (!data.isDefault) {
        const [anyDefault] = await tx
          .select({ id: laborRates.id })
          .from(laborRates)
          .where(eq(laborRates.isDefault, true))
          .limit(1);
        if (!anyDefault) {
          const [firstActive] = await tx
            .select({ id: laborRates.id })
            .from(laborRates)
            .where(eq(laborRates.active, true))
            .limit(1);
          if (firstActive) {
            await tx
              .update(laborRates)
              .set({ isDefault: true })
              .where(eq(laborRates.id, firstActive.id));
          }
        }
      }
    });
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "A labor rate with this name already exists.",
      }),
    };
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
