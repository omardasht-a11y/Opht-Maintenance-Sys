import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { Boxes, Package, Plus } from "lucide-react";
import { db } from "@/db";
import { parts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

export default async function PartsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);
  const { page: rawPage } = await searchParams;
  const page = parsePage(rawPage);

  const fetched = await db
    .select({
      id: parts.id,
      name: parts.name,
      partNumber: parts.partNumber,
      manufacturer: parts.manufacturer,
      unitCostUsd: parts.unitCostUsd,
      minStock: parts.minStock,
      totalOnHand: sql<number>`coalesce((select sum("stock_levels"."quantity")::int from "stock_levels" where "stock_levels"."part_id" = "parts"."id"), 0)`,
    })
    .from(parts)
    .orderBy(asc(parts.name))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);
  const lowStockCount = rows.filter((r) => r.totalOnHand <= r.minStock).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Parts catalog"
        description={
          lowStockCount > 0
            ? `Spare parts and consumables tracked across warehouse and field vans. ${lowStockCount} part${lowStockCount === 1 ? "" : "s"} on this page at or below reorder point.`
            : "Spare parts and consumables tracked across warehouse and field vans."
        }
        actions={
          <>
            <Link href="/stock" className={buttonSecondaryClass}>
              <Boxes className="h-4 w-4 text-[#0F766E]" />
              {tr("Stock & movements")}
            </Link>
            {can(user.role, "devices:write") && (
              <Link href="/parts/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {tr("Add part")}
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
                  <th className="px-5 py-3 text-start">{tr("Part")}</th>
                  <th className="px-5 py-3 text-start">{tr("Part number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Manufacturer")}</th>
                  <th className="px-5 py-3 text-start">{tr("Unit cost")}</th>
                  <th className="px-5 py-3 text-start">{tr("On hand")}</th>
                  <th className="px-5 py-3 text-start">{tr("Min")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const low = row.totalOnHand <= row.minStock;
                  return (
                    <tr key={row.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">
                            {row.name}
                          </span>
                          {low && (
                            <StatusBadge label="Low stock" tone="warning" />
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                        {row.partNumber}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {row.manufacturer ?? "—"}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                        {row.unitCostUsd ? `${row.unitCostUsd} USD` : "—"}
                      </td>
                      <td
                        className={`px-5 py-3.5 font-mono text-xs font-semibold ${
                          low ? "text-amber-700" : "text-slate-800"
                        }`}
                      >
                        {row.totalOnHand}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                        {row.minStock}
                      </td>
                      <td className="px-5 py-3.5 text-end">
                        {can(user.role, "devices:write") && (
                          <Link
                            href={`/parts/${row.id}/edit`}
                            className="text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                          >
                            {tr("Edit")}
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Package className="h-5 w-5" />}
            title="No parts in the catalog yet"
            description="Add ophthalmic replacement parts and consumables to track stock and work-order usage."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/parts/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add part")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination basePath="/parts" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
