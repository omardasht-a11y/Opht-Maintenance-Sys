import Link from "next/link";
import { asc } from "drizzle-orm";
import { Award, Plus } from "lucide-react";
import { db } from "@/db";
import { referenceStandards } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { todayIso } from "@/lib/pm";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export default async function ReferenceStandardsPage() {
  const [user, { tr }] = await Promise.all([
    requirePermission("devices:read"),
    getI18n(),
  ]);
  const today = todayIso();

  const rows = await db
    .select()
    .from(referenceStandards)
    .orderBy(asc(referenceStandards.certificateExpiry));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reference standards"
        description="Calibration traceability instruments. A calibration performed against an expired standard certificate cannot be recorded as passed."
        actions={
          can(user.role, "devices:write") ? (
            <Link href="/reference-standards/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Add standard")}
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
                  <th className="px-5 py-3 text-start">{tr("Instrument")}</th>
                  <th className="px-5 py-3 text-start">{tr("Serial")}</th>
                  <th className="px-5 py-3 text-start">{tr("Certificate")}</th>
                  <th className="px-5 py-3 text-start">{tr("Expiry")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const expired = row.certificateExpiry < today;
                  const expiringSoon =
                    !expired &&
                    new Date(row.certificateExpiry).getTime() -
                      new Date(today).getTime() <
                      30 * 24 * 60 * 60 * 1000;
                  return (
                    <tr key={row.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {row.name}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                        {row.serialNumber ?? "—"}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                        {row.certificateNumber}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                        {row.certificateExpiry}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <StatusBadge
                          label={
                            expired
                              ? "Expired"
                              : expiringSoon
                                ? "Expiring soon"
                                : "Valid"
                          }
                          tone={
                            expired ? "danger" : expiringSoon ? "warning" : "success"
                          }
                        />
                      </td>
                      <td className="px-5 py-3.5 text-end">
                        {can(user.role, "devices:write") && (
                          <Link
                            href={`/reference-standards/${row.id}/edit`}
                            className="text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                          >
                            {tr("Edit")}
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Award className="h-5 w-5" />}
            title="No reference standards yet"
            description="Add the certified reference instruments your ophthalmic calibrations are traceable to."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/reference-standards/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add standard")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
