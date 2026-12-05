import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { stockLevels, stockMovements } from "@/db/schema";
import type { StockMovementType } from "@/db/schema";

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  receipt: "Receipt",
  consumption: "Consumption",
  adjustment: "Adjustment",
};

/**
 * Append-only stock ledger. Every movement writes one ledger row and keeps
 * stock_levels in step in the same flow. The level update is a single atomic
 * SQL increment (insert the row on first touch), so the resultingQuantity
 * recorded on the ledger row is the quantity the database actually ended at.
 *
 * Consumption is rejected when it would drive the level negative; adjustments
 * may correct a level in either direction but never below zero.
 */
export async function recordStockMovement(input: {
  partId: string;
  locationId: string;
  type: StockMovementType;
  /** Positive magnitude for receipt/consumption; signed for adjustment. */
  quantity: number;
  unitCostUsd?: string | null;
  workOrderId?: string | null;
  note?: string | null;
  actorUserId?: string | null;
}): Promise<{ resultingQuantity: number }> {
  const delta =
    input.type === "receipt"
      ? Math.abs(input.quantity)
      : input.type === "consumption"
        ? -Math.abs(input.quantity)
        : input.quantity; // adjustment: signed

  if (!Number.isInteger(delta)) {
    throw new Error("Quantity must be a whole number.");
  }
  if (delta === 0) {
    throw new Error("Quantity cannot be zero.");
  }

  const [updated] = await db
    .insert(stockLevels)
    .values({ partId: input.partId, locationId: input.locationId, quantity: delta })
    .onConflictDoUpdate({
      target: [stockLevels.partId, stockLevels.locationId],
      set: {
        quantity: sql`${stockLevels.quantity} + ${delta}`,
        updatedAt: new Date(),
      },
    })
    .returning({ quantity: stockLevels.quantity });

  if (!updated || updated.quantity < 0) {
    // Roll the level back (or remove the row we just created) before failing.
    if (updated) {
      await db
        .update(stockLevels)
        .set({ quantity: sql`${stockLevels.quantity} - ${delta}` })
        .where(
          and(
            eq(stockLevels.partId, input.partId),
            eq(stockLevels.locationId, input.locationId),
          ),
        );
    }
    throw new Error("Not enough stock at this location for this movement.");
  }

  await db.insert(stockMovements).values({
    partId: input.partId,
    locationId: input.locationId,
    type: input.type,
    quantityDelta: delta,
    resultingQuantity: updated.quantity,
    unitCostUsd: input.unitCostUsd ?? null,
    workOrderId: input.workOrderId ?? null,
    note: input.note ?? null,
    actorUserId: input.actorUserId ?? null,
  });

  return { resultingQuantity: updated.quantity };
}
