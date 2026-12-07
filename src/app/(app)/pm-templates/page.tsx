import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { FileCheck2, Plus } from "lucide-react";
import { db } from "@/db";
import { pmTemplates } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { DEVICE_CATEGORY_LABELS } from "@/lib/labels";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function PmTemplatesPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);

  const rows = await db
    .select({
      id: pmTemplates.id,
      name: pmTemplates.name,
      deviceCategory: pmTemplates.deviceCategory,
      version: pmTemplates.version,
      active: pmTemplates.active,
      itemCount: sql<number>`(select count(*)::int from "pm_template_items" where "pm_template_items"."template_id" = "pm_templates"."id")`,
    })
    .from(pmTemplates)
    .orderBy(asc(pmTemplates.name));

  return (
    <div className="space-y-5">
      <PageHeader
        title="PM templates"
        description="Document-controlled preventive maintenance checklists. Every edit increments the template version."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/pm-templates/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Add template")}
            </Link>
          ) : undefined
        }
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Template name")}</th>
                  <th className="px-5 py-3 text-start">{tr("Category")}</th>
                  <th className="px-5 py-3 text-start">{tr("Version")}</th>
                  <th className="px-5 py-3 text-start">{tr("Items")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.name}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={DEVICE_CATEGORY_LABELS[row.deviceCategory]}
                        tone="teal"
                        dot={false}
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      v{row.version}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.itemCount}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={row.active ? "Active" : "Inactive"}
                        tone={row.active ? "success" : "neutral"}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      {can(user.role, "devices:write") && (
                        <Link
                          href={`/pm-templates/${row.id}/edit`}
                          className="text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                        >
                          {tr("Edit")}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<FileCheck2 className="h-5 w-5" />}
            title="No PM templates yet"
            description="Create a versioned checklist template for your ophthalmic device categories."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/pm-templates/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add template")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
