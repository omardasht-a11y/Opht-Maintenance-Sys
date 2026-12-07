import Link from "next/link";
import { and, desc, eq, gte, ilike, lte, or, type SQL } from "drizzle-orm";
import { Plus, Wrench, Filter, Search } from "lucide-react";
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
import { can } from "@/lib/rbac";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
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
    q?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  const [user, { locale, tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const {
    status: statusFilter,
    technician: techFilter,
    priority: priorityFilter,
    q: rawQuery,
    from: fromDate,
    to: toDate,
    page: rawPage,
  } = await searchParams;
  const page = parsePage(rawPage);
  const q = rawQuery?.trim() ?? "";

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
  if (q.length > 0) {
    const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(
      or(
        ilike(workOrders.number, pattern),
        ilike(workOrders.faultReport, pattern),
        ilike(devices.serialNumber, pattern),
        ilike(deviceModels.manufacturer, pattern),
        ilike(deviceModels.model, pattern),
        ilike(clients.name, pattern),
      )!,
    );
  }
  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    conditions.push(gte(workOrders.openedAt, new Date(`${fromDate}T00:00:00Z`)));
  }
  if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    conditions.push(lte(workOrders.openedAt, new Date(`${toDate}T23:59:59.999Z`)));
  }

  const [fetched, technicians] = await Promise.all([
    db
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
      .offset(pageOffset(page)),
    db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(and(eq(users.role, "technician"), eq(users.active, true))),
  ]);

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);
  const hasFilters = Boolean(
    statusFilter || techFilter || priorityFilter || q || fromDate || toDate,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Work orders"
        description="Track corrective repairs and scheduled preventive maintenance across all client sites."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/work-orders/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("New work order")}
            </Link>
          ) : undefined
        }
      />

      {/* Filter Bar */}
      <Card className="p-4">
        <form
          className="flex flex-wrap items-end gap-3"
          action="/work-orders"
        >
          <div className="min-w-52 flex-1">
            <label
              htmlFor="wo-search"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {isAr ? "بحث" : "Search"}
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="wo-search"
                name="q"
                type="search"
                defaultValue={q}
                placeholder={
                  isAr
                    ? "رقم أمر العمل، العميل، الرقم التسلسلي..."
                    : "WO #, client, serial #, fault..."
                }
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pe-3 ps-8 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-[#0B1526] dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="status"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {tr("Status")}
            </label>
            <select
              id="status"
              name="status"
              defaultValue={statusFilter ?? ""}
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
            >
              <option value="">{tr("All statuses")}</option>
              {workOrderStatusEnum.enumValues.map((s) => (
                <option key={s} value={s}>
                  {tr(WORK_ORDER_STATUS_LABELS[s])}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="priority"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {tr("Priority")}
            </label>
            <select
              id="priority"
              name="priority"
              defaultValue={priorityFilter ?? ""}
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
            >
              <option value="">{tr("All priorities")}</option>
              {workOrderPriorityEnum.enumValues.map((p) => (
                <option key={p} value={p}>
                  {tr(WORK_ORDER_PRIORITY_LABELS[p])}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="technician"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {tr("Engineer")}
            </label>
            <select
              id="technician"
              name="technician"
              defaultValue={techFilter ?? ""}
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
            >
              <option value="">{tr("All engineers")}</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="wo-from"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {isAr ? "من تاريخ" : "From"}
            </label>
            <input
              id="wo-from"
              name="from"
              type="date"
              defaultValue={fromDate ?? ""}
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-[#0B1526] dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="wo-to"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {isAr ? "إلى تاريخ" : "To"}
            </label>
            <input
              id="wo-to"
              name="to"
              type="date"
              defaultValue={toDate ?? ""}
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-[#0B1526] dark:text-slate-100"
            />
          </div>
          <button type="submit" className={buttonSecondaryClass}>
            <Filter className="h-3.5 w-3.5" />
            {tr("Apply")}
          </button>
          {hasFilters && (
            <Link
              href="/work-orders"
              className="inline-flex h-10 items-center px-2 text-xs font-medium text-slate-500 underline hover:text-slate-900"
            >
              {tr("Reset")}
            </Link>
          )}
        </form>
      </Card>

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Device")}</th>
                  <th className="px-5 py-3 text-start">{tr("Client")}</th>
                  <th className="px-5 py-3 text-start">{tr("Priority")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Engineer")}</th>
                  <th className="px-5 py-3 text-start">{tr("Opened")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/work-orders/${row.id}`}
                        className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                      >
                        {row.number}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {row.manufacturer} {row.model}
                      </div>
                      <span className="font-mono text-xs text-slate-500">
                        S/N {row.serialNumber}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{row.clientName}</td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={WORK_ORDER_PRIORITY_LABELS[row.priority]}
                        tone={statusTone(row.priority)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={WORK_ORDER_STATUS_LABELS[row.status]}
                        tone={statusTone(row.status)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                      {row.technicianName ?? (
                        <span className="text-slate-400">{tr("Unassigned")}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">
                      {row.openedAt.toISOString().slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Wrench className="h-5 w-5" />}
            title="No work orders found"
            description={
              hasFilters
                ? "Try adjusting or resetting your filters."
                : "Create your first work order to start tracking repairs."
            }
            action={
              can(user.role, "devices:write") ? (
                <Link href="/work-orders/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("New work order")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination
        basePath="/work-orders"
        params={{
          status: statusFilter,
          technician: techFilter,
          priority: priorityFilter,
          q: q || undefined,
          from: fromDate,
          to: toDate,
        }}
        page={page}
        hasMore={hasMore}
      />
    </div>
  );
}
