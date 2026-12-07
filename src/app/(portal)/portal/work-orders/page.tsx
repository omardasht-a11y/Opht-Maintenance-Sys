import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Wrench } from "lucide-react";
import { db } from "@/db";
import { deviceModels, devices, sites, workOrders } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { WORK_ORDER_STATUS_LABELS } from "@/lib/work-orders";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

export default async function PortalWorkOrdersPage() {
  const [user, { tr }] = await Promise.all([requirePortalUser(), getI18n()]);

  const rows = await db
    .select({
      id: workOrders.id,
      number: workOrders.number,
      faultReport: workOrders.faultReport,
      type: workOrders.type,
      priority: workOrders.priority,
      status: workOrders.status,
      openedAt: workOrders.openedAt,
      closedAt: workOrders.closedAt,
      serialNumber: devices.serialNumber,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(sites.clientId, user.clientId))
    .orderBy(desc(workOrders.openedAt));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Service history"
        description="Complete preventive and corrective work-order records performed on your devices."
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Device")}</th>
                  <th className="px-5 py-3 text-start">{tr("Type")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Opened")}</th>
                  <th className="px-5 py-3 text-start">{tr("Closed")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/portal/work-orders/${row.id}`}
                        className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                      >
                        {row.number}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {row.manufacturer} {row.model}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        S/N {row.serialNumber}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={row.type}
                        tone={statusTone(row.type)}
                        dot={false}
                        className="capitalize"
                      />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={WORK_ORDER_STATUS_LABELS[row.status]}
                        tone={statusTone(row.status)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.openedAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.closedAt
                        ? row.closedAt.toISOString().slice(0, 10)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Wrench className="h-5 w-5" />}
            title="No service visits recorded yet"
            description="Completed and in-progress work orders will appear here."
          />
        )}
      </Card>
    </div>
  );
}
