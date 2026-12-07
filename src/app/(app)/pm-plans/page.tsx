import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { ClipboardList, Plus } from "lucide-react";
import { db } from "@/db";
import { pmPlans, pmTemplates, deviceModels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function PmPlansPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);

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
    <div className="space-y-5">
      <PageHeader
        title="PM plans"
        description="Tie a device model to a checklist template and recurrence interval. Every in-service device gets its own schedule."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/pm-plans/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Add plan")}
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
                  <th className="px-5 py-3 text-start">{tr("Device model")}</th>
                  <th className="px-5 py-3 text-start">{tr("Checklist template")}</th>
                  <th className="px-5 py-3 text-start">{tr("Interval")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.manufacturer} {row.model}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {row.templateName}{" "}
                      <span className="font-mono text-xs text-slate-400">
                        v{row.templateVersion}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      {tr(`Every ${row.intervalDays} days`)}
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
                          href={`/pm-plans/${row.id}/edit`}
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
            icon={<ClipboardList className="h-5 w-5" />}
            title="No PM plans yet"
            description="Create a PM template first, then attach a recurring plan per device model."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/pm-plans/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add plan")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
