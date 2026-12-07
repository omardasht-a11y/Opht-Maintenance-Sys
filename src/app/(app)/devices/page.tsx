import Link from "next/link";
import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { Filter, Microscope, Plus, Search } from "lucide-react";
import { db } from "@/db";
import {
  clients,
  deviceModels,
  devices,
  deviceStatusEnum,
  sites,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { DEVICE_RISK_CLASS_LABELS, DEVICE_STATUS_LABELS } from "@/lib/labels";
import { isUuid } from "@/lib/db-errors";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    site?: string;
    status?: string;
    q?: string;
    page?: string;
  }>;
}) {
  const [user, { locale, tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const {
    site: siteFilter,
    status: statusFilter,
    q: rawQuery,
    page: rawPage,
  } = await searchParams;
  const page = parsePage(rawPage);
  const validSite = siteFilter && isUuid(siteFilter) ? siteFilter : undefined;
  const query = rawQuery?.trim() || "";

  const conditions: SQL[] = [];
  if (validSite) conditions.push(eq(devices.siteId, validSite));
  if (
    statusFilter &&
    (deviceStatusEnum.enumValues as readonly string[]).includes(statusFilter)
  ) {
    conditions.push(eq(devices.status, statusFilter as never));
  }
  if (query) {
    const pattern = `%${query}%`;
    const match = or(
      ilike(devices.serialNumber, pattern),
      ilike(devices.assetTag, pattern),
      ilike(devices.udi, pattern),
      ilike(deviceModels.manufacturer, pattern),
      ilike(deviceModels.model, pattern),
      ilike(clients.name, pattern),
    );
    if (match) conditions.push(match);
  }

  const fetched = await db
    .select({
      id: devices.id,
      serialNumber: devices.serialNumber,
      assetTag: devices.assetTag,
      department: devices.department,
      roomLocation: devices.roomLocation,
      riskClass: devices.riskClass,
      status: devices.status,
      installationDate: devices.installationDate,
      warrantyUntil: devices.warrantyUntil,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      siteName: sites.name,
      clientName: clients.name,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(devices.createdAt))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);
  const hasFilters = Boolean(validSite || statusFilter || query);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Devices"
        description="Installed ophthalmic instruments tracked by serial number, clinic location, and warranty status."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/devices/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Register device")}
            </Link>
          ) : undefined
        }
      />

      {/* Search & Status Filter */}
      <Card className="p-4">
        <form className="flex flex-wrap items-end gap-3" action="/devices">
          <div className="min-w-[220px] flex-1">
            <label
              htmlFor="q"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {isAr ? "بحث" : "Search"}
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="q"
                name="q"
                defaultValue={query}
                placeholder={
                  isAr
                    ? "الرقم التسلسلي، رقم الأصل، الموديل، العميل…"
                    : "Serial, asset tag, UDI, model, client…"
                }
                className="block w-full rounded-lg border border-slate-300 bg-white py-2 pe-3 ps-9 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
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
              {deviceStatusEnum.enumValues.map((s) => (
                <option key={s} value={s}>
                  {tr(DEVICE_STATUS_LABELS[s])}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={buttonSecondaryClass}>
            <Filter className="h-3.5 w-3.5" />
            {tr("Apply")}
          </button>
          {hasFilters && (
            <Link
              href="/devices"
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
                  <th className="px-5 py-3 text-start">{tr("Device")}</th>
                  <th className="px-5 py-3 text-start">{tr("Serial number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Client / site")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Warranty until")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/devices/${row.id}`}
                        className="font-medium text-[#0B2545] hover:text-[#0F766E] hover:underline"
                      >
                        {row.manufacturer} {row.model}
                      </Link>
                      {row.riskClass && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          {tr(DEVICE_RISK_CLASS_LABELS[row.riskClass])}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      <div>{row.serialNumber}</div>
                      {row.assetTag && (
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {row.assetTag}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <div>
                        <span className="font-medium text-slate-800">
                          {row.clientName}
                        </span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        {row.siteName}
                      </div>
                      {(row.department || row.roomLocation) && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          {[row.department, row.roomLocation]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={DEVICE_STATUS_LABELS[row.status]}
                        tone={statusTone(row.status)}
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.warrantyUntil ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-end">
                      <div className="inline-flex items-center gap-3">
                        <Link
                          href={`/devices/${row.id}`}
                          className="text-xs font-medium text-[#0F766E] hover:underline"
                        >
                          {tr("View")}
                        </Link>
                        {can(user.role, "devices:write") && (
                          <Link
                            href={`/devices/${row.id}/edit`}
                            className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline"
                          >
                            {tr("Edit")}
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Microscope className="h-5 w-5" />}
            title="No devices registered yet"
            description="Register your first ophthalmic instrument to track work orders, PM schedules, and calibrations."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/devices/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Register device")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination
        basePath="/devices"
        params={{ site: validSite, status: statusFilter, q: query || undefined }}
        page={page}
        hasMore={hasMore}
      />
    </div>
  );
}
