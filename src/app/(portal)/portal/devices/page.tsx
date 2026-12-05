import { eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceModels, devices, sites } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";

export default async function PortalDevicesPage() {
  const user = await requirePortalUser();

  const rows = await db
    .select({
      id: devices.id,
      serialNumber: devices.serialNumber,
      status: devices.status,
      installationDate: devices.installationDate,
      warrantyUntil: devices.warrantyUntil,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      category: deviceModels.category,
      siteName: sites.name,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(sites.clientId, user.clientId))
    .orderBy(sites.name, devices.serialNumber);

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Your devices</h1>
      <p className="mt-1 text-sm text-gray-600">
        Equipment we maintain for your organization.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Serial number</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Site</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Warranty until</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">
                  {row.manufacturer} {row.model}
                </td>
                <td className="px-4 py-3 text-gray-600">{row.serialNumber}</td>
                <td className="px-4 py-3 text-gray-600">{row.category}</td>
                <td className="px-4 py-3 text-gray-600">{row.siteName}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.status.replace("_", " ")}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.warrantyUntil ?? "—"}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No devices registered for your organization yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
