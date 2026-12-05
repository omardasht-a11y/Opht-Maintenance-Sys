import Link from "next/link";
import { desc, eq } from "drizzle-orm";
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
import { can } from "@/lib/rbac";
import { GeneratePmButton } from "./generate-button";
import {
  deriveScheduleStatus,
  PM_SCHEDULE_STATUS_LABELS,
  type PmScheduleStatus,
} from "@/lib/pm";

const STATUS_FILTERS: (PmScheduleStatus | "all")[] = [
  "all",
  "overdue",
  "due",
  "scheduled",
  "in_progress",
  "completed",
];

function statusBadge(status: PmScheduleStatus) {
  const classes: Record<PmScheduleStatus, string> = {
    scheduled: "bg-gray-100 text-gray-600",
    due: "bg-amber-50 text-amber-700",
    overdue: "bg-red-50 text-red-700",
    in_progress: "bg-blue-50 text-blue-700",
    completed: "bg-green-50 text-green-700",
  };
  return (
    <span className={`rounded px-2 py-0.5 text-xs ${classes[status]}`}>
      {PM_SCHEDULE_STATUS_LABELS[status]}
    </span>
  );
}

export default async function PmSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requirePermission("devices:read");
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
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">PM schedule</h1>
        <div className="flex gap-2 text-sm">
          {STATUS_FILTERS.map((filter) => (
            <Link
              key={filter}
              href={filter === "all" ? "/pm" : `/pm?status=${filter}`}
              className={
                filter === activeFilter
                  ? "rounded bg-gray-900 px-2 py-1 text-xs text-white"
                  : "rounded bg-gray-100 px-2 py-1 text-xs text-gray-600 hover:bg-gray-200"
              }
            >
              {filter === "all" ? "All" : PM_SCHEDULE_STATUS_LABELS[filter]}
            </Link>
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Occurrences are generated from PM plans. When a preventive work order is
        closed, the next occurrence is scheduled automatically.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Due</th>
              <th className="px-4 py-3 font-medium">Client / site</th>
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Template</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Work order</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 text-gray-900">{row.dueDate}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.clientName} / {row.siteName}
                </td>
                <td className="px-4 py-3 text-gray-900">
                  {row.manufacturer} {row.model}
                  <span className="ml-2 text-xs text-gray-400">
                    S/N {row.deviceSerial}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.templateName} (v{row.templateVersion})
                </td>
                <td className="px-4 py-3">{statusBadge(row.derived)}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.workOrderId ? (
                    <Link
                      href={`/work-orders/${row.workOrderId}`}
                      className="text-gray-900 underline hover:text-gray-600"
                    >
                      {row.workOrderNumber}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {can(user.role, "devices:write") &&
                    !row.workOrderId &&
                    (row.derived === "due" || row.derived === "overdue") &&
                    row.deviceStatus === "in_service" && (
                      <GeneratePmButton scheduleId={row.id} />
                    )}
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No occurrences here. Create a PM plan to start scheduling.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
