import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Microscope, Plus } from "lucide-react";
import { db } from "@/db";
import { clients, deviceModels, devices, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { DEVICE_STATUS_LABELS } from "@/lib/labels";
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
  searchParams: Promise<{ site?: string; page?: string }>;
}) {
  const user = await requirePermission("devices:read");
  const { site: siteFilter, page: rawPage } = await searchParams;
  const page = parsePage(rawPage);
  const validSite = siteFilter && isUuid(siteFilter) ? siteFilter : undefined;

  const fetched = await db
    .select({
      id: devices.id,
      serialNumber: devices.serialNumber,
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
    .where(validSite ? eq(devices.siteId, validSite) : undefined)
    .orderBy(desc(devices.createdAt))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Devices"
        description="Installed ophthalmic instruments tracked by serial number, clinic location, and warranty status."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/devices/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              Register device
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
                  <th className="px-5 py-3 text-start">Device</th>
                  <th className="px-5 py-3 text-start">Serial number</th>
                  <th className="px-5 py-3 text-start">Client / site</th>
                  <th className="px-5 py-3 text-start">Status</th>
                  <th className="px-5 py-3 text-start">Warranty until</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.manufacturer} {row.model}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      {row.serialNumber}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <span className="font-medium text-slate-800">
                        {row.clientName}
                      </span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      {row.siteName}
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
                    <td className="px-5 py-3.5 text-end">
                      <Link
                        href={`/devices/${row.id}/edit`}
                        className="text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                      >
                        Edit
                      </Link>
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
                  Register device
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination
        basePath="/devices"
        params={{ site: validSite }}
        page={page}
        hasMore={hasMore}
      />
    </div>
  );
}
