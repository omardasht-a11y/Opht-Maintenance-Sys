import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { pmTemplates, pmTemplateItems } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { DEVICE_CATEGORY_LABELS } from "@/lib/labels";

export default async function PmTemplatesPage() {
  const user = await requirePermission("devices:read");

  const rows = await db
    .select({
      id: pmTemplates.id,
      name: pmTemplates.name,
      deviceCategory: pmTemplates.deviceCategory,
      version: pmTemplates.version,
      active: pmTemplates.active,
      itemCount: sql<number>`(select count(*)::int from ${pmTemplateItems} where ${pmTemplateItems.templateId} = ${pmTemplates.id})`,
    })
    .from(pmTemplates)
    .orderBy(asc(pmTemplates.name));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">PM templates</h1>
        {can(user.role, "devices:write") && (
          <Link href="/pm-templates/new" className={buttonClass}>
            Add template
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Curated preventive-maintenance checklists per device category. Editing a
        template creates a new version; completed checklists keep the version
        they were executed against.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Version</th>
              <th className="px-4 py-3 font-medium">Items</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">{row.name}</td>
                <td className="px-4 py-3 text-gray-600">
                  {DEVICE_CATEGORY_LABELS[row.deviceCategory]}
                </td>
                <td className="px-4 py-3 text-gray-600">v{row.version}</td>
                <td className="px-4 py-3 text-gray-600">{row.itemCount}</td>
                <td className="px-4 py-3">
                  <span
                    className={
                      row.active
                        ? "rounded bg-green-50 px-2 py-0.5 text-xs text-green-700"
                        : "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-500"
                    }
                  >
                    {row.active ? "Active" : "Retired"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {can(user.role, "devices:write") && (
                    <Link
                      href={`/pm-templates/${row.id}/edit`}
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
                  No PM templates yet. Create one per device category you
                  service.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
