import Link from "next/link";
import { desc, eq } from "drizzle-orm";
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
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { todayIso } from "@/lib/pm";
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
  const user = await requirePermission("devices:read");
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
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Calibrations</h1>
        {can(user.role, "devices:write") && (
          <Link href="/calibrations/new" className={buttonClass}>
            Record calibration
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Each record keeps a snapshot of the reference standard certificate as it
        stood on the calibration date, so the traceability chain survives later
        certificate renewals.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Device</th>
              <th className="px-4 py-3 font-medium">Standard</th>
              <th className="px-4 py-3 font-medium">Result</th>
              <th className="px-4 py-3 font-medium">Performed</th>
              <th className="px-4 py-3 font-medium">Next due</th>
              <th className="px-4 py-3 font-medium">Work order</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const overdue =
                row.nextDueDate !== null && row.nextDueDate < today;
              return (
                <tr key={row.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 text-gray-900">
                    {row.manufacturer} {row.model}
                    <span className="ml-2 text-xs text-gray-400">
                      S/N {row.serialNumber}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.standardName}
                    <span className="ml-2 text-xs text-gray-400">
                      cert {row.standardCertificateNumber} (exp{" "}
                      {row.standardCertificateExpiry})
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        row.result === "pass"
                          ? "rounded bg-green-50 px-2 py-0.5 text-xs text-green-700"
                          : "rounded bg-red-50 px-2 py-0.5 text-xs text-red-700"
                      }
                    >
                      {row.result === "pass" ? "Pass" : "Fail"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.performedAt}
                    {row.performedByName && (
                      <span className="ml-2 text-xs text-gray-400">
                        {row.performedByName}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {row.nextDueDate ? (
                      <span
                        className={
                          overdue ? "font-medium text-red-600" : "text-gray-600"
                        }
                      >
                        {row.nextDueDate}
                        {overdue ? " (overdue)" : ""}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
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
                    <Link
                      href={`/calibrations/${row.id}/certificate`}
                      className="text-sm text-gray-900 underline hover:text-gray-600"
                    >
                      Certificate
                    </Link>
                    {can(user.role, "devices:write") && (
                      <span>
                        {" · "}
                        <Link
                          href={`/calibrations/${row.id}/edit`}
                          className="text-sm text-gray-900 underline hover:text-gray-600"
                        >
                          Edit
                        </Link>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No calibration records yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination basePath="/calibrations" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
