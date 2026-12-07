import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { CalendarClock } from "lucide-react";
import { db } from "@/db";
import {
  pmSchedules,
  pmPlans,
  pmTemplates,
  devices,
  deviceModels,
  sites,
  clients,
  workOrders,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { GeneratePmButton } from "./generate-button";
import {
  deriveScheduleStatus,
  PM_SCHEDULE_STATUS_LABELS,
  type PmScheduleStatus,
} from "@/lib/pm";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

const STATUS_FILTERS: (PmScheduleStatus | "all")[] = [
  "all",
  "overdue",
  "due",
  "scheduled",
  "in_progress",
  "completed",
];

export default async function PmSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const [user, { t, tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);
  const { status: statusFilter } = await searchParams;
  const activeFilter = STATUS_FILTERS.includes(statusFilter as PmScheduleStatus)
    ? (statusFilter as PmScheduleStatus)
    : "all";

  const rows = await db
    .select({
      id: pmSchedules.id,
      dueDate: pmSchedules.dueDate,
      completedAt: pmSchedules.completedAt,
      deviceSerial: devices.serialNumber,
      deviceStatus: devices.status,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      siteName: sites.name,
      clientName: clients.name,
      templateName: pmTemplates.name,
      templateVersion: pmTemplates.version,
      workOrderId: workOrders.id,
      workOrderNumber: workOrders.number,
      workOrderStatus: workOrders.status,
    })
    .from(pmSchedules)
    .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
    .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
    .leftJoin(workOrders, eq(pmSchedules.workOrderId, workOrders.id))
    .orderBy(desc(pmSchedules.dueDate));

  const enriched = rows.map((row) => ({
    ...row,
    derived: deriveScheduleStatus({
      dueDate: row.dueDate,
      workOrderStatus: row.workOrderStatus,
    }),
  }));

  const visible =
    activeFilter === "all"
      ? enriched
      : enriched.filter((row) => row.derived === activeFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        title="PM schedule"
        description="Occurrences are generated from PM plans. Closing a preventive work order schedules the next occurrence automatically."
      />

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((filter) => (
          <Link
            key={filter}
            href={filter === "all" ? "/pm" : `/pm?status=${filter}`}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              filter === activeFilter
                ? "bg-[#0B2545] text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {filter === "all"
              ? t("common.all")
              : tr(PM_SCHEDULE_STATUS_LABELS[filter])}
          </Link>
        ))}
      </div>

      <Card>
        {visible.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Due")}</th>
                  <th className="px-5 py-3 text-start">{tr("Client / site")}</th>
                  <th className="px-5 py-3 text-start">{tr("Device")}</th>
                  <th className="px-5 py-3 text-start">{tr("Template")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Work order")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-medium text-slate-900">
                      {row.dueDate}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <span className="font-medium text-slate-800">
                        {row.clientName}
                      </span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      {row.siteName}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {row.manufacturer} {row.model}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        S/N {row.deviceSerial}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {row.templateName}{" "}
                      <span className="font-mono text-xs text-slate-400">
                        v{row.templateVersion}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={PM_SCHEDULE_STATUS_LABELS[row.derived]}
                        tone={statusTone(row.derived)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      {row.workOrderId ? (
                        <Link
                          href={`/work-orders/${row.workOrderId}`}
                          className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                        >
                          {row.workOrderNumber}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-end">
                      {can(user.role, "devices:write") &&
                        !row.workOrderId &&
                        (row.derived === "due" || row.derived === "overdue") &&
                        row.deviceStatus === "in_service" && (
                          <GeneratePmButton scheduleId={row.id} />
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" />}
            title="No PM occurrences found"
            description="Create a PM plan for a device model to start automatic scheduling."
          />
        )}
      </Card>
    </div>
  );
}
