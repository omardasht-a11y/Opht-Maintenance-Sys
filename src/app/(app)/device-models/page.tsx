import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { deviceModels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { DEVICE_CATEGORY_LABELS } from "@/lib/labels";

export default async function DeviceModelsPage() {
  const user = await requirePermission("devices:read");

  const rows = await db
    .select()
    .from(deviceModels)
    .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Device models</h1>
        {can(user.role, "devices:write") && (
          <Link href="/device-models/new" className={buttonClass}>
            Add model
          </Link>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Manufacturer</th>
              <th className="px-4 py-3 font-medium">Model</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">
                  {row.manufacturer}
                </td>
                <td className="px-4 py-3 text-gray-900">{row.model}</td>
                <td className="px-4 py-3 text-gray-600">
                  {DEVICE_CATEGORY_LABELS[row.category]}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/device-models/${row.id}/edit`}
                    className="text-sm text-gray-900 underline hover:text-gray-600"
                  >
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                  No device models yet. Add one or use CSV import.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
