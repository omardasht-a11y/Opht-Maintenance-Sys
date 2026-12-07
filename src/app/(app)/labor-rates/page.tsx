import Link from "next/link";
import { asc } from "drizzle-orm";
import { Clock, Plus } from "lucide-react";
import { db } from "@/db";
import { laborRates } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function LaborRatesPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("billing:read"),
    getI18n(),
  ]);

  const rows = await db
    .select()
    .from(laborRates)
    .orderBy(asc(laborRates.name));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Labor rates"
        description="Hourly engineering rates used when billing work orders. The default rate applies unless an active contract overrides it."
        actions={
          can(user.role, "billing:write") ? (
            <Link href="/labor-rates/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Add rate")}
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
                  <th className="px-5 py-3 text-start">{tr("Rate name")}</th>
                  <th className="px-5 py-3 text-start">{tr("Hourly rate")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Notes")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900">
                          {row.name}
                        </span>
                        {row.isDefault && (
                          <StatusBadge label="Default" tone="teal" dot={false} />
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                      {row.hourlyRateUsd} USD / hr
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={row.active ? "Active" : "Inactive"}
                        tone={row.active ? "success" : "neutral"}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {row.notes ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      {can(user.role, "billing:write") && (
                        <Link
                          href={`/labor-rates/${row.id}/edit`}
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
            icon={<Clock className="h-5 w-5" />}
            title="No labor rates yet"
            description="Add at least one hourly labor rate and mark it as default for invoice generation."
            action={
              can(user.role, "billing:write") ? (
                <Link href="/labor-rates/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add rate")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
