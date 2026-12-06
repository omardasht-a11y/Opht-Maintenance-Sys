import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { parts, stockLevels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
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
  const user = await requirePermission("devices:read");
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
      totalOnHand: sql<number>`coalesce((select sum(${stockLevels.quantity})::int from ${stockLevels} where ${stockLevels.partId} = ${parts.id}), 0)`,
    })
    .from(parts)
    .orderBy(asc(parts.name))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  const lowStockCount = rows.filter((r) => r.totalOnHand <= r.minStock).length;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Parts</h1>
        <div className="flex gap-2">
          <Link href="/stock" className="text-sm text-gray-600 underline hover:text-gray-900 self-center">
            Stock &amp; movements
          </Link>
          {can(user.role, "devices:write") && (
            <Link href="/parts/new" className={buttonClass}>
              Add part
            </Link>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Spare-parts catalog. Stock lives at locations (warehouse and vans) and
        is tracked in an append-only movement ledger; work orders consume from
        a location when a catalog part is added.
        {lowStockCount > 0 && (
          <span className="ml-1 font-medium text-amber-700">
            {lowStockCount} part{lowStockCount === 1 ? "" : "s"} at or below
            minimum stock.
          </span>
        )}
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Part number</th>
              <th className="px-4 py-3 font-medium">Manufacturer</th>
              <th className="px-4 py-3 font-medium">Unit cost</th>
              <th className="px-4 py-3 font-medium">On hand</th>
              <th className="px-4 py-3 font-medium">Min</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const low = row.totalOnHand <= row.minStock;
              return (
                <tr key={row.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {row.name}
                    {low && (
                      <span className="ml-2 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                        Low stock
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{row.partNumber}</td>
                  <td className="px-4 py-3 text-gray-600">{row.manufacturer ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.unitCostUsd ? `${row.unitCostUsd} USD` : "—"}
                  </td>
                  <td className={low ? "px-4 py-3 font-medium text-amber-700" : "px-4 py-3 text-gray-600"}>
                    {row.totalOnHand}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{row.minStock}</td>
                  <td className="px-4 py-3 text-right">
                    {can(user.role, "devices:write") && (
                      <Link
                        href={`/parts/${row.id}/edit`}
                        className="text-sm text-gray-900 underline hover:text-gray-600"
                      >
                        Edit
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No parts in the catalog yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination basePath="/parts" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
