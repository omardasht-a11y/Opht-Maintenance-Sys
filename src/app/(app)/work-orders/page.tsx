import Link from "next/link";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  clients,
  deviceModels,
  devices,
  sites,
  users,
  workOrders,
  workOrderPriorityEnum,
  workOrderStatusEnum,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { buttonClass } from "@/lib/form-state";
import { isUuid } from "@/lib/db-errors";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";
import {
  WORK_ORDER_PRIORITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
} from "@/lib/work-orders";

export default async function WorkOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    technician?: string;
    priority?: string;
    page?: string;
  }>;
}) {
  await requirePermission("devices:read");
  const {
    status: statusFilter,
    technician: techFilter,
    priority: priorityFilter,
    page: rawPage,
  } = await searchParams;
  const page = parsePage(rawPage);

  const conditions: SQL[] = [];
  if (
    statusFilter &&
    (workOrderStatusEnum.enumValues as readonly string[]).includes(statusFilter)
  ) {
    conditions.push(eq(workOrders.status, statusFilter as never));
  }
  if (
    priorityFilter &&
    (workOrderPriorityEnum.enumValues as readonly string[]).includes(priorityFilter)
  ) {
    conditions.push(eq(workOrders.priority, priorityFilter as never));
  }
  if (techFilter && isUuid(techFilter)) {
    conditions.push(eq(workOrders.assignedTechnicianId, techFilter));
  }

  const fetched = await db
    .select({
      id: workOrders.id,
      number: workOrders.number,
      status: workOrders.status,
      priority: workOrders.priority,
      faultReport: workOrders.faultReport,
      openedAt: workOrders.openedAt,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      clientName: clients.name,
      technicianName: users.name,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(workOrders.openedAt))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  const technicians = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.role, "technician"), eq(users.active, true)));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Work orders</h1>
        <Link href="/work-orders/new" className={buttonClass}>
          New work order
        </Link>
      </div>

      <form className="mt-3 flex flex-wrap items-end gap-2" action="/work-orders">
        <div>
          <label htmlFor="status" className="block text-xs text-gray-500">
            Status
          </label>
          <select
            id="status"
            name="status"
            defaultValue={statusFilter ?? ""}
            className="mt-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="">All</option>
            {workOrderStatusEnum.enumValues.map((s) => (
              <option key={s} value={s}>
                {WORK_ORDER_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="technician" className="block text-xs text-gray-500">
            Technician
          </label>
          <select
            id="technician"
            name="technician"
            defaultValue={techFilter ?? ""}
            className="mt-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="">All</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="priority" className="block text-xs text-gray-500">
            Priority
          </label>
          <select
            id="priority"
            name="priority"
            defaultValue={priorityFilter ?? ""}
            className="mt-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="">All</option>
            {workOrderPriorityEnum.enumValues.map((p) => (
              <option key={p} value={p}>
                {WORK_ORDER_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
        >
          Apply
        </button>
      </form>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Technician</th>
              <th className="px-4 py-3 font-medium">Opened</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3">
                  <Link
                    href={`/work-orders/${row.id}`}
                    className="font-medium text-gray-900 underline hover:text-gray-600"
                  >
                    {row.number}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-900">
                  {row.manufacturer} {row.model}
                  <span className="block text-xs text-gray-500">
                    SN {row.serialNumber}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.clientName}</td>
                <td className="px-4 py-3 text-gray-600">
                  {WORK_ORDER_PRIORITY_LABELS[row.priority]}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {WORK_ORDER_STATUS_LABELS[row.status]}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.technicianName ?? "Unassigned"}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.openedAt.toISOString().slice(0, 10)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No work orders found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        basePath="/work-orders"
        params={{
          status: statusFilter,
          technician: techFilter,
          priority: priorityFilter,
        }}
        page={page}
        hasMore={hasMore}
      />
    </div>
  );
}
