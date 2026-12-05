import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, contracts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  active: "bg-green-50 text-green-700",
  terminated: "bg-red-50 text-red-700",
};

export default async function ContractsPage() {
  const user = await requirePermission("billing:read");

  const rows = await db
    .select({
      id: contracts.id,
      number: contracts.number,
      title: contracts.title,
      status: contracts.status,
      startDate: contracts.startDate,
      endDate: contracts.endDate,
      billingIntervalMonths: contracts.billingIntervalMonths,
      defaultPeriodicFeeUsd: contracts.defaultPeriodicFeeUsd,
      clientName: clients.name,
    })
    .from(contracts)
    .innerJoin(clients, eq(contracts.clientId, clients.id))
    .orderBy(desc(contracts.createdAt));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Contracts</h1>
        {can(user.role, "billing:write") && (
          <Link href="/contracts/new" className={buttonClass}>
            New contract
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Per-device maintenance contracts. A contract covers devices of one
        client, bills a periodic fee per device per interval, and can override
        the labor rate for its devices. Only active contracts generate fee
        periods.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">Period</th>
              <th className="px-4 py-3 font-medium">Interval</th>
              <th className="px-4 py-3 font-medium">Fee / device</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-gray-100 last:border-0"
              >
                <td className="px-4 py-3 font-medium text-gray-900">
                  <Link
                    href={`/contracts/${row.id}`}
                    className="underline hover:text-gray-600"
                  >
                    {row.number}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.title}</td>
                <td className="px-4 py-3 text-gray-600">{row.clientName}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.startDate}
                  {row.endDate ? ` → ${row.endDate}` : " → open"}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.billingIntervalMonths} mo
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.defaultPeriodicFeeUsd} USD
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[row.status] ?? "bg-gray-100 text-gray-700"}`}
                  >
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No contracts yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
