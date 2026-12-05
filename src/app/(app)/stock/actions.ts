"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { parts, stockLocations } from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { recordStockMovement } from "@/lib/stock";
import { mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const movementSchema = z
  .object({
    partId: z.string().uuid("Choose a part"),
    locationId: z.string().uuid("Choose a location"),
    type: z.enum(["receipt", "consumption", "adjustment"]),
    quantity: z.coerce.number().int("Whole numbers only").min(-1_000_000).max(1_000_000),
    unitCost: z.coerce
      .number()
      .min(0, "Cost cannot be negative")
      .max(1_000_000)
      .optional()
      .or(z.literal("")),
    note: z.string().trim().max(2000).optional(),
  })
  .refine(
    (d) => d.quantity !== 0,
    { message: "Quantity cannot be zero.", path: ["quantity"] },
  )
  .refine(
    (d) => d.type === "adjustment" || d.quantity > 0,
    { message: "Quantity must be positive for receipts and consumptions.", path: ["quantity"] },
  );

export async function recordMovement(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const parsed = movementSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [part] = await db
    .select({ id: parts.id, name: parts.name })
    .from(parts)
    .where(eq(parts.id, data.partId))
    .limit(1);
  if (!part) return { error: "Part not found." };

  const [location] = await db
    .select({ id: stockLocations.id, name: stockLocations.name, active: stockLocations.active })
    .from(stockLocations)
    .where(eq(stockLocations.id, data.locationId))
    .limit(1);
  if (!location) return { error: "Stock location not found." };
  if (!location.active) {
    return { error: "This location is inactive; pick an active one." };
  }

  try {
    const { resultingQuantity } = await recordStockMovement({
      partId: data.partId,
      locationId: data.locationId,
      type: data.type,
      quantity: data.quantity,
      unitCostUsd:
        data.type === "receipt" && data.unitCost !== "" && data.unitCost !== undefined
          ? data.unitCost.toFixed(2)
          : null,
      note: data.note || null,
      actorUserId: user.id,
    });

    await recordAudit({
      actor: user,
      action: "create",
      entity: "stock_movements",
      entityId: data.partId,
      newValues: {
        part: part.name,
        location: location.name,
        type: data.type,
        quantity: data.quantity,
        resultingQuantity,
        note: data.note || null,
      },
      ipAddress: await clientIp(),
    });
  } catch (error) {
    return {
      error: mapActionError(error, {
        fallback: "The movement could not be recorded.",
      }),
    };
  }

  revalidatePath("/stock");
  revalidatePath("/parts");
  return { success: "Movement recorded." };
}
