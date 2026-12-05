import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceModels, devices, sites, workOrders } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";

export default async function PortalWorkOrdersPage() {
  const user = await requirePortalUser();

  const rows = await db
    .select({
      id: workOrders.id,
      number: workOrders.number,
      faultReport: workOrders.faultReport,
      type: workOrders.type,
      priority: workOrders.priority,
      status: workOrders.status,
      openedAt: workOrders.openedAt,
      closedAt: workOrders.closedAt,
      serialNumber: devices.serialNumber,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(sites.clientId, user.clientId))
    .orderBy(desc(workOrders.openedAt));

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Work orders</h1>
      <p className="mt-1 text-sm text-gray-600">
        Service work performed on your devices, including the full record of
        each visit.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Opened</th>
              <th className="px-4 py-3 font-medium">Closed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">
                  <Link
                    href={`/portal/work-orders/${row.id}`}
                    className="underline hover:text-gray-600"
                  >
                    {row.number}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.manufacturer} {row.model} ({row.serialNumber})
                </td>
                <td className="px-4 py-3 text-gray-600">{row.type}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.status.replace("_", " ")}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.openedAt.toISOString().slice(0, 10)}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.closedAt ? row.closedAt.toISOString().slice(0, 10) : "—"}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No work orders yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
