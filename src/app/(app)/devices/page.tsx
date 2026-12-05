import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, devices, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { DEVICE_STATUS_LABELS } from "@/lib/labels";

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<{ site?: string }>;
}) {
  const user = await requirePermission("devices:read");
  const { site: siteFilter } = await searchParams;

  const baseQuery = db
    .select({
      id: devices.id,
      serialNumber: devices.serialNumber,
      status: devices.status,
      installationDate: devices.installationDate,
      warrantyUntil: devices.warrantyUntil,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      siteName: sites.name,
      clientName: clients.name,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .orderBy(desc(devices.createdAt));

  const rows = siteFilter
    ? await baseQuery.where(eq(devices.siteId, siteFilter))
    : await baseQuery;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Devices</h1>
        {can(user.role, "devices:write") && (
          <Link href="/devices/new" className={buttonClass}>
            Register device
          </Link>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Serial number</th>
              <th className="px-4 py-3 font-medium">Client / site</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Warranty until</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">
                  {row.manufacturer} {row.model}
                </td>
                <td className="px-4 py-3 text-gray-600">{row.serialNumber}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.clientName} — {row.siteName}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {DEVICE_STATUS_LABELS[row.status]}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.warrantyUntil ?? "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/devices/${row.id}/edit`}
                    className="text-sm text-gray-900 underline hover:text-gray-600"
                  >
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No devices registered yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
