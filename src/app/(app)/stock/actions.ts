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
    lotNumber: z.string().trim().max(80).optional().or(z.literal("")),
    expiryDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry date must be YYYY-MM-DD")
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
      lotNumber: data.lotNumber || null,
      expiryDate: data.expiryDate || null,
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

// ---------------------------------------------------------------------------
// Phase 2: Atomic Stock Transfer (Warehouse <-> Service Van)
// ---------------------------------------------------------------------------

const transferSchema = z
  .object({
    partId: z.string().uuid("Choose a part"),
    fromLocationId: z.string().uuid("Choose source location"),
    toLocationId: z.string().uuid("Choose destination location"),
    quantity: z.coerce.number().int("Whole numbers only").min(1).max(1_000_000),
    lotNumber: z.string().trim().max(80).optional().or(z.literal("")),
    expiryDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry date must be YYYY-MM-DD")
      .optional()
      .or(z.literal("")),
    note: z.string().trim().max(2000).optional(),
  })
  .refine((d) => d.fromLocationId !== d.toLocationId, {
    message: "Source and destination locations must be different.",
    path: ["toLocationId"],
  });

export async function transferStock(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");
  const parsed = transferSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [[part], [fromLoc], [toLoc]] = await Promise.all([
    db
      .select({ id: parts.id, name: parts.name })
      .from(parts)
      .where(eq(parts.id, data.partId))
      .limit(1),
    db
      .select({ id: stockLocations.id, name: stockLocations.name, active: stockLocations.active })
      .from(stockLocations)
      .where(eq(stockLocations.id, data.fromLocationId))
      .limit(1),
    db
      .select({ id: stockLocations.id, name: stockLocations.name, active: stockLocations.active })
      .from(stockLocations)
      .where(eq(stockLocations.id, data.toLocationId))
      .limit(1),
  ]);

  if (!part) return { error: "Part not found." };
  if (!fromLoc || !fromLoc.active) return { error: "Source location is invalid or inactive." };
  if (!toLoc || !toLoc.active) return { error: "Destination location is invalid or inactive." };

  const noteSuffix = data.note ? ` — ${data.note}` : "";

  try {
    await db.transaction(async (tx) => {
      await recordStockMovement(
        {
          partId: data.partId,
          locationId: data.fromLocationId,
          type: "consumption",
          quantity: data.quantity,
          lotNumber: data.lotNumber || null,
          expiryDate: data.expiryDate || null,
          note: `Transfer → ${toLoc.name}${noteSuffix}`,
          actorUserId: user.id,
        },
        tx,
      );
      await recordStockMovement(
        {
          partId: data.partId,
          locationId: data.toLocationId,
          type: "receipt",
          quantity: data.quantity,
          lotNumber: data.lotNumber || null,
          expiryDate: data.expiryDate || null,
          note: `Transfer ← ${fromLoc.name}${noteSuffix}`,
          actorUserId: user.id,
        },
        tx,
      );
    });

    await recordAudit({
      actor: user,
      action: "create",
      entity: "stock_movements",
      entityId: data.partId,
      newValues: {
        kind: "transfer",
        part: part.name,
        from: fromLoc.name,
        to: toLoc.name,
        quantity: data.quantity,
        lotNumber: data.lotNumber || null,
        expiryDate: data.expiryDate || null,
      },
      ipAddress: await clientIp(),
    });
  } catch (error) {
    return {
      error: mapActionError(error, {
        fallback: "The transfer could not be completed.",
      }),
    };
  }

  revalidatePath("/stock");
  revalidatePath("/parts");
  return { success: "Stock transferred successfully." };
}
