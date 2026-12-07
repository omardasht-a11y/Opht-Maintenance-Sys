import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { Boxes, Plus, Warehouse } from "lucide-react";
import { db } from "@/db";
import { stockLocations } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function StockLocationsPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);

  const rows = await db
    .select({
      id: stockLocations.id,
      name: stockLocations.name,
      type: stockLocations.type,
      active: stockLocations.active,
      distinctParts: sql<number>`coalesce((select count(*)::int from "stock_levels" where "stock_levels"."location_id" = "stock_locations"."id" and "stock_levels"."quantity" <> 0), 0)`,
      totalUnits: sql<number>`coalesce((select sum("stock_levels"."quantity")::int from "stock_levels" where "stock_levels"."location_id" = "stock_locations"."id"), 0)`,
    })
    .from(stockLocations)
    .orderBy(asc(stockLocations.name));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock locations"
        description="Warehouses and mobile field engineering vans holding spare parts."
        actions={
          <>
            <Link href="/stock" className={buttonSecondaryClass}>
              <Boxes className="h-4 w-4 text-[#0F766E]" />
              {tr("Stock & movements")}
            </Link>
            {can(user.role, "devices:write") && (
              <Link href="/stock/locations/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {tr("Add location")}
              </Link>
            )}
          </>
        }
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Location")}</th>
                  <th className="px-5 py-3 text-start">{tr("Type")}</th>
                  <th className="px-5 py-3 text-start">{tr("Distinct parts")}</th>
                  <th className="px-5 py-3 text-start">{tr("Total units")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.name}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={row.type === "warehouse" ? "Warehouse" : "Field van"}
                        tone={row.type === "warehouse" ? "info" : "teal"}
                        dot={false}
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      {row.distinctParts}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      {row.totalUnits}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={row.active ? "Active" : "Inactive"}
                        tone={row.active ? "success" : "neutral"}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      {can(user.role, "devices:write") && (
                        <Link
                          href={`/stock/locations/${row.id}/edit`}
                          className="text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                        >
                            {tr("Edit")}
                          </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Warehouse className="h-5 w-5" />}
            title="No stock locations yet"
            description="Create a central warehouse or field engineer van before recording stock receipts."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/stock/locations/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add location")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
