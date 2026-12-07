import { sql } from "drizzle-orm";
import { db, type DbClient } from "@/db";
import { stockLevels, stockMovements } from "@/db/schema";
import type { StockMovementType } from "@/db/schema";
import { StockError } from "@/lib/db-errors";

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  receipt: "Receipt",
  consumption: "Consumption",
  adjustment: "Adjustment",
};

/**
 * Append-only stock ledger. Every movement updates stock_levels and writes one
 * ledger row inside a single SQL transaction. If the caller passes an existing
 * transaction `tx`, it participates in that transaction; otherwise it opens
 * its own transaction so negative stock or ledger failures roll back cleanly.
 */
export async function recordStockMovement(
  input: {
    partId: string;
    locationId: string;
    type: StockMovementType;
    /** Positive integer for receipt/consumption; signed non-zero integer for adjustment. */
    quantity: number;
    unitCostUsd?: string | null;
    workOrderId?: string | null;
    lotNumber?: string | null;
    expiryDate?: string | null;
    note?: string | null;
    actorUserId?: string | null;
  },
  executor?: DbClient,
): Promise<{ resultingQuantity: number }> {
  if (!Number.isInteger(input.quantity)) {
    throw new StockError("Quantity must be a whole number.");
  }
  if (input.quantity === 0) {
    throw new StockError("Quantity cannot be zero.");
  }
  if (
    (input.type === "receipt" || input.type === "consumption") &&
    input.quantity < 0
  ) {
    throw new StockError("Quantity must be a positive whole number.");
  }

  const delta =
    input.type === "receipt"
      ? input.quantity
      : input.type === "consumption"
        ? -input.quantity
        : input.quantity; // adjustment: signed

  const execute = async (tx: DbClient) => {
    const [updated] = await tx
      .insert(stockLevels)
      .values({
        partId: input.partId,
        locationId: input.locationId,
        quantity: delta,
      })
      .onConflictDoUpdate({
        target: [stockLevels.partId, stockLevels.locationId],
        set: {
          quantity: sql`${stockLevels.quantity} + ${delta}`,
          updatedAt: new Date(),
        },
      })
      .returning({ quantity: stockLevels.quantity });

    if (!updated || updated.quantity < 0) {
      throw new StockError("Not enough stock at this location for this movement.");
    }

    await tx.insert(stockMovements).values({
      partId: input.partId,
      locationId: input.locationId,
      type: input.type,
      quantityDelta: delta,
      resultingQuantity: updated.quantity,
      unitCostUsd: input.unitCostUsd ?? null,
      workOrderId: input.workOrderId ?? null,
      lotNumber: input.lotNumber ?? null,
      expiryDate: input.expiryDate ?? null,
      note: input.note ?? null,
      actorUserId: input.actorUserId ?? null,
    });

    return { resultingQuantity: updated.quantity };
  };

  if (executor) {
    return execute(executor);
  }
  return db.transaction(async (tx) => execute(tx));
}
