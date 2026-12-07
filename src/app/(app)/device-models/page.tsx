import Link from "next/link";
import { asc } from "drizzle-orm";
import { Cpu, Plus } from "lucide-react";
import { db } from "@/db";
import { deviceModels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { DEVICE_CATEGORY_LABELS } from "@/lib/labels";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function DeviceModelsPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);

  const rows = await db
    .select()
    .from(deviceModels)
    .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Device models"
        description="Catalog of ophthalmic equipment models (phacoemulsifiers, OCTs, surgical microscopes, lasers, biometers)."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/device-models/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Add model")}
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
                  <th className="px-5 py-3 text-start">{tr("Manufacturer")}</th>
                  <th className="px-5 py-3 text-start">{tr("Model")}</th>
                  <th className="px-5 py-3 text-start">{tr("Category")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.manufacturer}
                    </td>
                    <td className="px-5 py-3.5 text-slate-900">{row.model}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={DEVICE_CATEGORY_LABELS[row.category]}
                        tone="teal"
                        dot={false}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      <Link
                        href={`/device-models/${row.id}/edit`}
                        className="text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                      >
                        {tr("Edit")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Cpu className="h-5 w-5" />}
            title="No device models yet"
            description="Add ophthalmic equipment models or import them via CSV."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/device-models/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add model")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
