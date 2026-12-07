import Link from "next/link";
import { eq } from "drizzle-orm";
import { Microscope, Plus } from "lucide-react";
import { db } from "@/db";
import { deviceModels, devices, sites } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import {
  DEVICE_CATEGORY_LABELS,
  DEVICE_RISK_CLASS_LABELS,
  DEVICE_STATUS_LABELS,
} from "@/lib/labels";
import { buttonClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

export default async function PortalDevicesPage() {
  const [user, { tr }] = await Promise.all([requirePortalUser(), getI18n()]);

  const rows = await db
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
      category: deviceModels.category,
      siteName: sites.name,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(sites.clientId, user.clientId))
    .orderBy(sites.name, devices.serialNumber);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Our devices"
        description="Ophthalmic instruments registered and maintained for your organization."
        actions={
          <Link href="/portal/devices/new" className={buttonClass}>
            <Plus className="h-4 w-4" />
            {tr("Register device")}
          </Link>
        }
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Device")}</th>
                  <th className="px-5 py-3 text-start">{tr("Serial number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Category")}</th>
                  <th className="px-5 py-3 text-start">{tr("Site")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Warranty until")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {row.manufacturer} {row.model}
                      </div>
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
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={DEVICE_CATEGORY_LABELS[row.category]}
                        tone="teal"
                        dot={false}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      <div>{row.siteName}</div>
                      {(row.department || row.roomLocation) && (
                        <div className="mt-0.5 text-xs text-slate-500">
                          {[row.department, row.roomLocation]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={DEVICE_STATUS_LABELS[row.status]}
                        tone={statusTone(row.status)}
                      />
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.warrantyUntil ?? "—"}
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
            description="Your service provider will register your ophthalmic equipment here."
            action={
              <Link href="/portal/devices/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {tr("Register device")}
              </Link>
            }
          />
        )}
      </Card>
    </div>
  );
}
