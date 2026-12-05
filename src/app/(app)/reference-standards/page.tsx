import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { referenceStandards } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { todayIso } from "@/lib/pm";

export default async function ReferenceStandardsPage() {
  const user = await requirePermission("devices:read");
  const today = todayIso();

  const rows = await db
    .select()
    .from(referenceStandards)
    .orderBy(asc(referenceStandards.certificateExpiry));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">
          Reference standards
        </h1>
        {can(user.role, "devices:write") && (
          <Link href="/reference-standards/new" className={buttonClass}>
            Add standard
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Traceability chain for calibrations: every calibration record links the
        standard and certificate it was performed against. A calibration with an
        expired certificate cannot be recorded as passed.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Instrument</th>
              <th className="px-4 py-3 font-medium">Serial</th>
              <th className="px-4 py-3 font-medium">Certificate</th>
              <th className="px-4 py-3 font-medium">Expiry</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const expired = row.certificateExpiry < today;
              const expiringSoon =
                !expired &&
                new Date(row.certificateExpiry).getTime() -
                  new Date(today).getTime() <
                  30 * 24 * 60 * 60 * 1000;
              return (
                <tr key={row.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 font-medium text-gray-900">{row.name}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.serialNumber ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.certificateNumber}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {row.certificateExpiry}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        expired
                          ? "rounded bg-red-50 px-2 py-0.5 text-xs text-red-700"
                          : expiringSoon
                            ? "rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700"
                            : "rounded bg-green-50 px-2 py-0.5 text-xs text-green-700"
                      }
                    >
                      {expired ? "Expired" : expiringSoon ? "Expiring soon" : "Valid"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {can(user.role, "devices:write") && (
                      <Link
                        href={`/reference-standards/${row.id}/edit`}
                        className="text-sm text-gray-900 underline hover:text-gray-600"
                      >
                        Edit
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No reference standards yet. Add the instruments your
                  calibrations are traceable to.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
