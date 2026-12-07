import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import { Boxes, Plus, Warehouse } from "lucide-react";
import { db } from "@/db";
import {
  parts,
  stockLocations,
  stockLevels,
  stockMovements,
  users,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { STOCK_MOVEMENT_LABELS } from "@/lib/stock";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function StockPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);
  const canManage = can(user.role, "devices:write");

  const [levels, movements] = await Promise.all([
    db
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
      .orderBy(asc(parts.name), asc(stockLocations.name)),
    db
      .select({
        id: stockMovements.id,
        type: stockMovements.type,
        quantityDelta: stockMovements.quantityDelta,
        resultingQuantity: stockMovements.resultingQuantity,
        unitCostUsd: stockMovements.unitCostUsd,
        lotNumber: stockMovements.lotNumber,
        expiryDate: stockMovements.expiryDate,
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
      .limit(50),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock & movements"
        description="On-hand quantities by warehouse/van and append-only inventory movement ledger."
        actions={
          <>
            <Link href="/stock/locations" className={buttonSecondaryClass}>
              <Warehouse className="h-4 w-4 text-[#0F766E]" />
              {tr("Locations")}
            </Link>
            {canManage && (
              <Link href="/stock/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {tr("Record movement")}
              </Link>
            )}
          </>
        }
      />

      <Card>
        <CardHeader
          title="Current stock levels"
          description="Active warehouse and field service van balances."
        />
        {levels.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Part")}</th>
                  <th className="px-5 py-3 text-start">{tr("Location")}</th>
                  <th className="px-5 py-3 text-start">{tr("Quantity")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {levels.map((row) => (
                  <tr
                    key={`${row.partId}-${row.locationName}`}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3.5">
                      <span className="font-medium text-slate-900">
                        {row.partName}
                      </span>
                      <span className="ms-2 font-mono text-xs text-slate-500">
                        {row.partNumber}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-slate-700">{row.locationName}</span>
                      <StatusBadge
                        label={row.locationType === "warehouse" ? "Warehouse" : "Van"}
                        tone={row.locationType === "warehouse" ? "info" : "teal"}
                        dot={false}
                        className="ms-2"
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                      {row.quantity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Boxes className="h-5 w-5" />}
            title="No stock recorded yet"
            description="Record an initial receipt to populate stock balances."
          />
        )}
      </Card>

      <Card>
        <CardHeader
          title="Movement ledger"
          description="Last 50 append-only receipts, work-order consumptions, and adjustments."
        />
        {movements.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("When")}</th>
                  <th className="px-5 py-3 text-start">{tr("Part")}</th>
                  <th className="px-5 py-3 text-start">{tr("Location")}</th>
                  <th className="px-5 py-3 text-start">{tr("Type")}</th>
                  <th className="px-5 py-3 text-start">{tr("Delta")}</th>
                  <th className="px-5 py-3 text-start">{tr("Result")}</th>
                  <th className="px-5 py-3 text-start">{tr("By")}</th>
                  <th className="px-5 py-3 text-start">{tr("Note")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">
                      {row.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="font-medium text-slate-900">
                        {row.partName}
                      </span>
                      <span className="ms-2 font-mono text-xs text-slate-500">
                        {row.partNumber}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {row.locationName}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={STOCK_MOVEMENT_LABELS[row.type]}
                        tone={
                          row.type === "receipt"
                            ? "success"
                            : row.type === "consumption"
                              ? "warning"
                              : "info"
                        }
                        dot={false}
                      />
                    </td>
                    <td
                      className={`whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold ${
                        row.quantityDelta < 0
                          ? "text-rose-600"
                          : "text-emerald-600"
                      }`}
                    >
                      {row.quantityDelta > 0
                        ? `+${row.quantityDelta}`
                        : row.quantityDelta}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      {row.resultingQuantity}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {row.actorName ?? tr("System")}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      <div>{row.note ?? "—"}</div>
                      {(row.lotNumber || row.expiryDate) && (
                        <div className="mt-0.5 flex flex-wrap gap-1.5 font-mono text-[11px] text-teal-600 dark:text-teal-400">
                          {row.lotNumber && <span>LOT {row.lotNumber}</span>}
                          {row.expiryDate && <span>EXP {row.expiryDate}</span>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Boxes className="h-5 w-5" />}
            title="No movements yet"
            description="Receipts, consumptions, and stock adjustments will appear here."
          />
        )}
      </Card>
    </div>
  );
}
