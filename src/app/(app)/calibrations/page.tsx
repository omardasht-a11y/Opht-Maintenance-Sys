import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { FileText, Gauge, Plus } from "lucide-react";
import { db } from "@/db";
import {
  calibrationRecords,
  deviceModels,
  devices,
  referenceStandards,
  users,
  workOrders,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { todayIso } from "@/lib/pm";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

export default async function CalibrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);
  const { page: rawPage } = await searchParams;
  const page = parsePage(rawPage);
  const today = todayIso();

  const fetched = await db
    .select({
      id: calibrationRecords.id,
      result: calibrationRecords.result,
      performedAt: calibrationRecords.performedAt,
      nextDueDate: calibrationRecords.nextDueDate,
      standardCertificateNumber: calibrationRecords.standardCertificateNumber,
      standardCertificateExpiry: calibrationRecords.standardCertificateExpiry,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      standardName: referenceStandards.name,
      performedByName: users.name,
      workOrderNumber: workOrders.number,
      workOrderId: workOrders.id,
    })
    .from(calibrationRecords)
    .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(
      referenceStandards,
      eq(calibrationRecords.referenceStandardId, referenceStandards.id),
    )
    .leftJoin(users, eq(calibrationRecords.performedByUserId, users.id))
    .leftJoin(workOrders, eq(calibrationRecords.workOrderId, workOrders.id))
    .orderBy(desc(calibrationRecords.performedAt))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calibrations"
        description="ISO-13485 traceability records keeping an immutable snapshot of the reference standard certificate on the calibration date."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/calibrations/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Record calibration")}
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
                  <th className="px-5 py-3 text-start">{tr("Device")}</th>
                  <th className="px-5 py-3 text-start">{tr("Reference standard")}</th>
                  <th className="px-5 py-3 text-start">{tr("Result")}</th>
                  <th className="px-5 py-3 text-start">{tr("Performed")}</th>
                  <th className="px-5 py-3 text-start">{tr("Next due")}</th>
                  <th className="px-5 py-3 text-start">{tr("Work order")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const overdue =
                    row.nextDueDate !== null && row.nextDueDate < today;
                  return (
                    <tr key={row.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">
                          {row.manufacturer} {row.model}
                        </div>
                        <div className="font-mono text-xs text-slate-500">
                          S/N {row.serialNumber}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-slate-700">{row.standardName}</div>
                        <div className="font-mono text-xs text-slate-500">
                          Cert {row.standardCertificateNumber} · exp{" "}
                          {row.standardCertificateExpiry}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <StatusBadge
                          label={row.result === "pass" ? "Pass" : "Fail"}
                          tone={statusTone(row.result)}
                        />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="font-mono text-xs text-slate-700">
                          {row.performedAt}
                        </div>
                        {row.performedByName && (
                          <div className="text-xs text-slate-500">
                            {row.performedByName}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        {row.nextDueDate ? (
                          <span
                            className={`font-mono text-xs ${
                              overdue
                                ? "font-semibold text-rose-600"
                                : "text-slate-600"
                            }`}
                          >
                            {row.nextDueDate}
                            {overdue ? " (overdue)" : ""}
                          </span>
                        ) : (
                          "—"
                        )}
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
                        <div className="inline-flex items-center gap-3">
                          <Link
                            href={`/calibrations/${row.id}/certificate`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            PDF
                          </Link>
                          {can(user.role, "devices:write") && (
                            <Link
                              href={`/calibrations/${row.id}/edit`}
                              className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline"
                            >
                              {tr("Edit")}
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Gauge className="h-5 w-5" />}
            title="No calibration records yet"
            description="Record traceable calibrations with measured values and downloadable PDF certificates."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/calibrations/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Record calibration")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination basePath="/calibrations" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
