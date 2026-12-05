import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pmPlans, pmTemplates, deviceModels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";

export default async function PmPlansPage() {
  const user = await requirePermission("devices:read");

  const rows = await db
    .select({
      id: pmPlans.id,
      intervalDays: pmPlans.intervalDays,
      active: pmPlans.active,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      templateName: pmTemplates.name,
      templateVersion: pmTemplates.version,
    })
    .from(pmPlans)
    .innerJoin(deviceModels, eq(pmPlans.deviceModelId, deviceModels.id))
    .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
    .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">PM plans</h1>
        {can(user.role, "devices:write") && (
          <Link href="/pm-plans/new" className={buttonClass}>
            Add plan
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        A plan ties a device model to a checklist template and an interval in
        days. Each in-service device of the model gets its own schedule.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Device model</th>
              <th className="px-4 py-3 font-medium">Template</th>
              <th className="px-4 py-3 font-medium">Interval</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">
                  {row.manufacturer} {row.model}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.templateName} (v{row.templateVersion})
                </td>
                <td className="px-4 py-3 text-gray-600">
                  every {row.intervalDays} days
                </td>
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
                      href={`/pm-plans/${row.id}/edit`}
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
                  No PM plans yet. Create a template first, then a plan per
                  device model.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
