import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { FileSignature, Plus } from "lucide-react";
import { db } from "@/db";
import { clients, contracts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

export default async function ContractsPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("billing:read"),
    getI18n(),
  ]);

  const rows = await db
    .select({
      id: contracts.id,
      number: contracts.number,
      title: contracts.title,
      status: contracts.status,
      startDate: contracts.startDate,
      endDate: contracts.endDate,
      billingIntervalMonths: contracts.billingIntervalMonths,
      defaultPeriodicFeeUsd: contracts.defaultPeriodicFeeUsd,
      clientName: clients.name,
    })
    .from(contracts)
    .innerJoin(clients, eq(contracts.clientId, clients.id))
    .orderBy(desc(contracts.createdAt));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contracts"
        description="Per-device maintenance agreements with periodic fees and optional contract labor-rate overrides."
        actions={
          can(user.role, "billing:write") ? (
            <Link href="/contracts/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("New contract")}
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
                  <th className="px-5 py-3 text-start">{tr("Number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Title")}</th>
                  <th className="px-5 py-3 text-start">{tr("Client")}</th>
                  <th className="px-5 py-3 text-start">{tr("Period")}</th>
                  <th className="px-5 py-3 text-start">{tr("Interval")}</th>
                  <th className="px-5 py-3 text-start">{tr("Fee / device")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/contracts/${row.id}`}
                        className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                      >
                        {row.number}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.title}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{row.clientName}</td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.startDate}
                      {row.endDate ? ` → ${row.endDate}` : " → open"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.billingIntervalMonths} mo
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-medium text-slate-800">
                      {row.defaultPeriodicFeeUsd} USD
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={row.status}
                        tone={statusTone(row.status)}
                        className="capitalize"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<FileSignature className="h-5 w-5" />}
            title="No contracts yet"
            description="Create a maintenance contract to cover a client's ophthalmic devices."
            action={
              can(user.role, "billing:write") ? (
                <Link href="/contracts/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("New contract")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
