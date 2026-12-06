import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { stockLocations } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";

export default async function StockLocationsPage() {
  const user = await requirePermission("devices:read");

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
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Stock locations</h1>
        <div className="flex gap-2">
          <Link href="/stock" className="text-sm text-gray-600 underline hover:text-gray-900 self-center">
            Stock &amp; movements
          </Link>
          {can(user.role, "devices:write") && (
            <Link href="/stock/locations/new" className={buttonClass}>
              Add location
            </Link>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Where parts live: a central warehouse and one location per service van.
        Movements move stock between them and work orders consume from them.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Parts held</th>
              <th className="px-4 py-3 font-medium">Total units</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">{row.name}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.type === "warehouse" ? "Warehouse" : "Service van"}
                </td>
                <td className="px-4 py-3 text-gray-600">{row.distinctParts}</td>
                <td className="px-4 py-3 text-gray-600">{row.totalUnits}</td>
                <td className="px-4 py-3">
                  <span
                    className={
                      row.active
                        ? "rounded bg-green-50 px-2 py-0.5 text-xs text-green-700"
                        : "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-500"
                    }
                  >
                    {row.active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {can(user.role, "devices:write") && (
                    <Link
                      href={`/stock/locations/${row.id}/edit`}
                      className="text-sm text-gray-900 underline hover:text-gray-600"
                    >
                      Edit
                    </Link>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No stock locations yet. Add a warehouse and one per van.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
