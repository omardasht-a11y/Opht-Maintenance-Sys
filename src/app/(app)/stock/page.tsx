import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  parts,
  stockLocations,
  stockLevels,
  stockMovements,
  users,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { STOCK_MOVEMENT_LABELS } from "@/lib/stock";

export default async function StockPage() {
  const user = await requirePermission("devices:read");
  const canManage = can(user.role, "devices:write");

  const levels = await db
    .select({
      partId: parts.id,
      partName: parts.name,
      partNumber: parts.partNumber,
      minStock: parts.minStock,
      locationName: stockLocations.name,
      locationType: stockLocations.type,
      quantity: stockLevels.quantity,
    })
    .from(stockLevels)
    .innerJoin(parts, eq(stockLevels.partId, parts.id))
    .innerJoin(stockLocations, eq(stockLevels.locationId, stockLocations.id))
    .where(and(eq(stockLocations.active, true)))
    .orderBy(asc(parts.name), asc(stockLocations.name));

  const movements = await db
    .select({
      id: stockMovements.id,
      type: stockMovements.type,
      quantityDelta: stockMovements.quantityDelta,
      resultingQuantity: stockMovements.resultingQuantity,
      unitCostUsd: stockMovements.unitCostUsd,
      note: stockMovements.note,
      createdAt: stockMovements.createdAt,
      partName: parts.name,
      partNumber: parts.partNumber,
      locationName: stockLocations.name,
      actorName: users.name,
    })
    .from(stockMovements)
    .innerJoin(parts, eq(stockMovements.partId, parts.id))
    .innerJoin(stockLocations, eq(stockMovements.locationId, stockLocations.id))
    .leftJoin(users, eq(stockMovements.actorUserId, users.id))
    .orderBy(desc(stockMovements.createdAt))
    .limit(50);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Stock &amp; movements</h1>
        <div className="flex gap-2">
          <Link href="/stock/locations" className="text-sm text-gray-600 underline hover:text-gray-900 self-center">
            Locations
          </Link>
          {canManage && (
            <Link href="/stock/new" className={buttonClass}>
              Record movement
            </Link>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Current quantities per part and location, then the movement ledger.
        Every change is an appended ledger row; nothing is ever edited or
        deleted.
      </p>

      <h2 className="mt-6 font-semibold text-gray-900">Current stock</h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Part</th>
              <th className="px-4 py-3 font-medium">Location</th>
              <th className="px-4 py-3 font-medium">Quantity</th>
            </tr>
          </thead>
          <tbody>
            {levels.map((row) => (
              <tr key={`${row.partId}-${row.locationName}`} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 text-gray-900">
                  {row.partName}
                  <span className="ml-2 text-xs text-gray-400">{row.partNumber}</span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.locationName}
                  <span className="ml-2 text-xs text-gray-400">
                    {row.locationType === "warehouse" ? "warehouse" : "van"}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.quantity}</td>
              </tr>
            ))}
            {levels.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-gray-500">
                  No stock recorded yet. Record a receipt to start.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-6 font-semibold text-gray-900">Movement ledger</h2>
      <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Part</th>
              <th className="px-4 py-3 font-medium">Location</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Change</th>
              <th className="px-4 py-3 font-medium">Result</th>
              <th className="px-4 py-3 font-medium">By</th>
              <th className="px-4 py-3 font-medium">Note</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 text-gray-600">
                  {row.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                </td>
                <td className="px-4 py-3 text-gray-900">
                  {row.partName}
                  <span className="ml-2 text-xs text-gray-400">{row.partNumber}</span>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.locationName}</td>
                <td className="px-4 py-3 text-gray-600">{STOCK_MOVEMENT_LABELS[row.type]}</td>
                <td className={row.quantityDelta < 0 ? "px-4 py-3 text-red-700" : "px-4 py-3 text-green-700"}>
                  {row.quantityDelta > 0 ? `+${row.quantityDelta}` : row.quantityDelta}
                </td>
                <td className="px-4 py-3 text-gray-600">{row.resultingQuantity}</td>
                <td className="px-4 py-3 text-gray-600">{row.actorName ?? "system"}</td>
                <td className="px-4 py-3 text-gray-500">{row.note ?? ""}</td>
              </tr>
            ))}
            {movements.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                  No movements yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
