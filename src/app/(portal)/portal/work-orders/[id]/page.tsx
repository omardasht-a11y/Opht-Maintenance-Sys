import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, FileText, Microscope, Package } from "lucide-react";
import { db } from "@/db";
import {
  deviceModels,
  devices,
  sites,
  users,
  workOrderEvents,
  workOrderParts,
  workOrders,
} from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

export default async function PortalWorkOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePortalUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

  const [wo] = await db
    .select({
      id: workOrders.id,
      number: workOrders.number,
      faultReport: workOrders.faultReport,
      type: workOrders.type,
      priority: workOrders.priority,
      status: workOrders.status,
      resolutionNotes: workOrders.resolutionNotes,
      openedAt: workOrders.openedAt,
      closedAt: workOrders.closedAt,
      serialNumber: devices.serialNumber,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      siteName: sites.name,
      technicianName: users.name,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
    .where(and(eq(workOrders.id, id), eq(sites.clientId, user.clientId)))
    .limit(1);
  if (!wo) notFound();

  const [events, partsUsed] = await Promise.all([
    db
      .select({
        id: workOrderEvents.id,
        eventType: workOrderEvents.eventType,
        note: workOrderEvents.note,
        minutes: workOrderEvents.minutes,
        fromStatus: workOrderEvents.fromStatus,
        toStatus: workOrderEvents.toStatus,
        createdAt: workOrderEvents.createdAt,
        authorName: users.name,
      })
      .from(workOrderEvents)
      .leftJoin(users, eq(workOrderEvents.actorUserId, users.id))
      .where(eq(workOrderEvents.workOrderId, wo.id))
      .orderBy(asc(workOrderEvents.createdAt)),
    db
      .select({
        id: workOrderParts.id,
        partName: workOrderParts.partName,
        quantity: workOrderParts.quantity,
        unitCostUsd: workOrderParts.unitCostUsd,
      })
      .from(workOrderParts)
      .where(eq(workOrderParts.workOrderId, wo.id))
      .orderBy(asc(workOrderParts.createdAt)),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/portal/work-orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.portal.workOrders")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={`${isAr ? "أمر عمل" : "Work order"} ${wo.number}`}
            subtitle={`${wo.manufacturer} ${wo.model} · SN ${wo.serialNumber} · ${wo.siteName}`}
            badge={
              <StatusBadge
                label={t(`status.${wo.status}`, wo.status.replace("_", " "))}
                tone={statusTone(wo.status)}
              />
            }
            actions={
              <Link
                href={`/work-orders/${wo.id}/report`}
                target="_blank"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <FileText className="h-4 w-4 text-[#0F766E]" />
                {isAr ? "تقرير الصيانة (PDF)" : "Service report (PDF)"}
              </Link>
            }
          />
        </div>
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Microscope className="h-4 w-4 text-[#0F766E]" />
          <h2 className="text-sm font-semibold text-slate-900">
            {isAr ? "تفاصيل الزيارة" : "Service details"}
          </h2>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "الجهاز" : "Device"}
            </dt>
            <dd className="font-medium text-slate-900">
              {wo.manufacturer} {wo.model}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "الموقع" : "Site"}
            </dt>
            <dd className="text-slate-800">{wo.siteName}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t("common.type")}</dt>
            <dd className="text-slate-800">
              {t(`status.${wo.type}`, wo.type)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t("common.priority")}</dt>
            <dd className="text-slate-800">
              {t(`status.${wo.priority}`, wo.priority)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "المهندس" : "Technician"}
            </dt>
            <dd className="text-slate-800">
              {wo.technicianName ?? t("common.unassigned")}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "الفتح / الإغلاق" : "Opened / Closed"}
            </dt>
            <dd className="font-mono text-xs text-slate-700">
              {wo.openedAt.toISOString().slice(0, 16).replace("T", " ")} →{" "}
              {wo.closedAt
                ? wo.closedAt.toISOString().slice(0, 16).replace("T", " ")
                : "—"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {isAr ? "وصف العطل" : "Fault report"}
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">
            {wo.faultReport}
          </p>
        </div>

        {wo.resolutionNotes && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isAr ? "ملخص الإصلاح" : "Resolution"}
            </p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">
              {wo.resolutionNotes}
            </p>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Package className="h-4 w-4 text-[#0F766E]" />
          <h2 className="text-sm font-semibold text-slate-900">
            {isAr ? "قطع الغيار المستخدمة" : "Parts used"}
          </h2>
        </div>
        {partsUsed.length === 0 ? (
          <p className="text-sm text-slate-500">
            {isAr ? "لا توجد قطع غيار مسجلة." : "No parts recorded."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {partsUsed.map((p) => (
              <li key={p.id} className="flex justify-between py-2">
                <span className="text-slate-900">
                  {p.partName} × {p.quantity}
                </span>
                <span className="font-mono text-xs text-slate-600">
                  {p.unitCostUsd} USD / {isAr ? "وحدة" : "unit"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title={isAr ? "سجل الصيانة" : "Service history"} />
        <div className="p-5">
          <ol className="space-y-4">
            {events.map((e) => (
              <li key={e.id} className="border-s-2 border-teal-200 ps-3.5">
                <p className="text-sm font-medium text-slate-900">
                  {e.eventType === "status_change"
                    ? `${t("common.status")}: ${e.fromStatus ?? "—"} → ${e.toStatus ?? "—"}`
                    : e.eventType === "time_entry"
                      ? isAr
                        ? `تسجيل وقت العمل (${e.minutes ?? 0} دقيقة)`
                        : `Labor logged (${e.minutes ?? 0} min)`
                      : e.eventType.replace("_", " ")}
                </p>
                {e.note && (
                  <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600">
                    {e.note}
                  </p>
                )}
                <p className="mt-1 font-mono text-xs text-slate-400">
                  {e.authorName ?? (isAr ? "النظام" : "System")} ·{" "}
                  {e.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                </p>
              </li>
            ))}
            {events.length === 0 && (
              <li className="text-sm text-slate-500">
                {isAr ? "لا توجد أحداث مسجلة." : "No events recorded."}
              </li>
            )}
          </ol>
        </div>
      </Card>
    </div>
  );
}
