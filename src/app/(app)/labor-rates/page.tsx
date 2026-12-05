import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { laborRates } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";

export default async function LaborRatesPage() {
  const user = await requirePermission("billing:read");

  const rows = await db
    .select()
    .from(laborRates)
    .orderBy(asc(laborRates.name));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Labor rates</h1>
        {can(user.role, "billing:write") && (
          <Link href="/labor-rates/new" className={buttonClass}>
            Add rate
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Role-based hourly rates used when billing labor on invoices. The
        default rate applies unless an active contract sets its own rate for
        the device.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Hourly rate</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Notes</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-gray-100 last:border-0"
              >
                <td className="px-4 py-3 font-medium text-gray-900">
                  {row.name}
                  {row.isDefault && (
                    <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                      Default
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.hourlyRateUsd} USD
                </td>
                <td className="px-4 py-3">
                  {row.active ? (
                    <span className="text-green-700">Active</span>
                  ) : (
                    <span className="text-gray-400">Inactive</span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">{row.notes ?? "—"}</td>
                <td className="px-4 py-3 text-right">
                  {can(user.role, "billing:write") && (
                    <Link
                      href={`/labor-rates/${row.id}/edit`}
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
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  No labor rates yet. Add at least one and mark it as the
                  default.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
