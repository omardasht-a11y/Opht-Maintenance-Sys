"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { stockLocations } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const locationSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  type: z.enum(["warehouse", "van"]),
  active: z.coerce.boolean(),
});

function parseActive(formData: FormData): boolean {
  return formData.get("active") === "on" || formData.get("active") === "true";
}

export async function createStockLocation(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = locationSchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    active: parseActive(formData),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [created] = await db
    .insert(stockLocations)
    .values({
      name: data.name,
      type: data.type,
      active: data.active,
    })
    .returning({ id: stockLocations.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "stock_locations",
    entityId: created.id,
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/stock/locations");
  return { success: "Stock location added." };
}

const updateSchema = locationSchema.extend({ id: z.string().uuid() });

export async function updateStockLocation(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = updateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    type: formData.get("type"),
    active: parseActive(formData),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, ...data } = parsed.data;

  const [before] = await db
    .select()
    .from(stockLocations)
    .where(eq(stockLocations.id, id))
    .limit(1);
  if (!before) return { error: "Stock location not found." };

  await db
    .update(stockLocations)
    .set({
      name: data.name,
      type: data.type,
      active: data.active,
      updatedAt: new Date(),
    })
    .where(eq(stockLocations.id, id));

  await recordAudit({
    actor: user,
    action: "update",
    entity: "stock_locations",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/stock/locations");
  revalidatePath(`/stock/locations/${id}/edit`);
  return { success: "Stock location saved." };
}
