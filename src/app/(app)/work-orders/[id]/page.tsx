import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  ArrowLeft,
  FileText,
  Microscope,
  Wrench,
  Gauge,
  Package,
  Clock,
  CheckCircle2,
  Paperclip,
  PenTool,
  ShieldCheck,
  MessageCircle,
} from "lucide-react";
import { db } from "@/db";
import {
  attachments,
  clients,
  deviceModels,
  devices,
  sites,
  users,
  workOrderEvents,
  workOrderParts,
  workOrders,
  pmSchedules,
  pmPlans,
  pmTemplates,
  pmTemplateItems,
  pmChecklistResults,
  calibrationRecords,
  referenceStandards,
  parts as partsCatalog,
  stockLocations,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import {
  nextStatuses,
  WORK_ORDER_PRIORITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
} from "@/lib/work-orders";
import { buildWhatsAppWebUrl } from "@/lib/whatsapp";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { MediaGallery } from "@/components/ui/media-gallery";
import {
  AssignForm,
  StatusForm,
  NoteForm,
  TimeForm,
  PartForm,
  ResolutionForm,
} from "./detail-forms";
import { PmChecklistForm, PmChecklistReadonly } from "./checklist-form";
import {
  ComplianceEstForm,
  CustomerSignaturePad,
  WorkOrderMediaUploader,
} from "./phase2-panels";

function formatUsd(value: string | null): string {
  if (!value) return "—";
  return `${Number(value).toFixed(2)} USD`;
}

export default async function WorkOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("devices:read");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { locale, t } = await getI18n();
  const isAr = locale === "ar";
  const canManage = user.role === "admin" || user.role === "service_manager";

  const [wo] = await db
    .select({
      wo: workOrders,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      category: deviceModels.category,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
      clientName: clients.name,
      technicianName: users.name,
      technicianPhone: users.phone,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
    .where(eq(workOrders.id, id))
    .limit(1);

  if (!wo) notFound();

  const [
    events,
    parts,
    technicians,
    catalogParts,
    activeLocations,
    woCalibrations,
    woAttachments,
  ] = await Promise.all([
      db
        .select({
          event: workOrderEvents,
          actorName: users.name,
        })
        .from(workOrderEvents)
        .leftJoin(users, eq(workOrderEvents.actorUserId, users.id))
        .where(eq(workOrderEvents.workOrderId, id))
        .orderBy(desc(workOrderEvents.createdAt)),
      db
        .select()
        .from(workOrderParts)
        .where(eq(workOrderParts.workOrderId, id))
        .orderBy(asc(workOrderParts.createdAt)),
      db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(eq(users.role, "technician")),
      db
        .select({
          id: partsCatalog.id,
          name: partsCatalog.name,
          partNumber: partsCatalog.partNumber,
          unitCostUsd: partsCatalog.unitCostUsd,
        })
        .from(partsCatalog)
        .orderBy(asc(partsCatalog.name)),
      db
        .select({ id: stockLocations.id, name: stockLocations.name })
        .from(stockLocations)
        .where(eq(stockLocations.active, true))
        .orderBy(asc(stockLocations.name)),
      db
        .select({
          id: calibrationRecords.id,
          result: calibrationRecords.result,
          performedAt: calibrationRecords.performedAt,
          standardName: referenceStandards.name,
          standardCertificateNumber: calibrationRecords.standardCertificateNumber,
        })
        .from(calibrationRecords)
        .innerJoin(
          referenceStandards,
          eq(calibrationRecords.referenceStandardId, referenceStandards.id),
        )
        .where(eq(calibrationRecords.workOrderId, id))
        .orderBy(desc(calibrationRecords.performedAt)),
      db
        .select({
          id: attachments.id,
          fileName: attachments.fileName,
          contentType: attachments.contentType,
          sizeBytes: attachments.sizeBytes,
        })
        .from(attachments)
        .where(
          and(eq(attachments.kind, "work_order"), eq(attachments.entityId, id)),
        )
        .orderBy(asc(attachments.createdAt)),
    ]);

  const partsTotal = parts.reduce(
    (sum, p) => sum + Number(p.unitCostUsd) * p.quantity,
    0,
  );
  const minutesTotal = events.reduce(
    (sum, e) => sum + (e.event.minutes ?? 0),
    0,
  );

  let pm: {
    templateName: string;
    templateVersion: number;
    items: { itemText: string; required: boolean }[];
    results: {
      itemText: string;
      result: "pass" | "fail" | "na";
      note: string | null;
    }[];
    editable: boolean;
  } | null = null;
  if (wo.wo.type === "preventive") {
    const [row] = await db
      .select({
        templateName: pmTemplates.name,
        templateVersion: pmTemplates.version,
        templateId: pmTemplates.id,
      })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
      .where(eq(pmSchedules.workOrderId, id))
      .limit(1);
    if (row) {
      const [items, results] = await Promise.all([
        db
          .select({
            itemText: pmTemplateItems.itemText,
            required: pmTemplateItems.required,
          })
          .from(pmTemplateItems)
          .where(eq(pmTemplateItems.templateId, row.templateId))
          .orderBy(asc(pmTemplateItems.position)),
        db
          .select({
            itemText: pmChecklistResults.itemText,
            result: pmChecklistResults.result,
            note: pmChecklistResults.note,
          })
          .from(pmChecklistResults)
          .where(eq(pmChecklistResults.workOrderId, id)),
      ]);
      pm = {
        templateName: row.templateName,
        templateVersion: row.templateVersion,
        items,
        results,
        editable: wo.wo.status !== "closed" && wo.wo.status !== "invoiced",
      };
    }
  }

  const eventLabel = (e: (typeof events)[number]) => {
    switch (e.event.eventType) {
      case "status_change":
        return `${t("common.status")}: ${e.event.fromStatus ? WORK_ORDER_STATUS_LABELS[e.event.fromStatus] : "?"} → ${e.event.toStatus ? WORK_ORDER_STATUS_LABELS[e.event.toStatus] : "?"}`;
      case "note":
        return e.event.note ?? "";
      case "time_entry":
        return `${isAr ? "وقت العمل" : "Time"}: ${e.event.minutes} min${e.event.note ? ` — ${e.event.note}` : ""}`;
      case "part_added":
        return `${isAr ? "قطعة غيار" : "Part"}: ${e.event.note ?? ""}`;
      case "assignment":
        return e.event.note ?? (isAr ? "تعيين مهندس" : "Assignment");
      case "checklist":
        return e.event.note ?? (isAr ? "تم تسجيل قائمة الفحص" : "Checklist recorded");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/work-orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.workOrders")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={wo.wo.number}
            subtitle={`${wo.manufacturer} ${wo.model} · ${wo.clientName} — ${wo.siteName}`}
            badge={
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={t(
                    `status.${wo.wo.status}`,
                    WORK_ORDER_STATUS_LABELS[wo.wo.status],
                  )}
                  tone={statusTone(wo.wo.status)}
                />
                <StatusBadge
                  label={t(
                    `status.${wo.wo.type}`,
                    wo.wo.type === "preventive" ? "Preventive" : "Corrective",
                  )}
                  tone={wo.wo.type === "preventive" ? "teal" : "neutral"}
                  dot={false}
                />
                <StatusBadge
                  label={t(
                    `status.${wo.wo.priority}`,
                    WORK_ORDER_PRIORITY_LABELS[wo.wo.priority],
                  )}
                  tone={statusTone(wo.wo.priority)}
                  dot={false}
                />
              </div>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const waMessage = isAr
                    ? `أمر عمل جديد: ${wo.wo.number}\nالعميل: ${wo.clientName} (${wo.siteName})\nالجهاز: ${wo.manufacturer} ${wo.model}\nالرقم التسلسلي: ${wo.serialNumber}\nالأولوية: ${t(`status.${wo.wo.priority}`, wo.wo.priority)}\nالعطل: ${wo.wo.faultReport}\nالرابط: https://opht-maintenance-sys.vercel.app/work-orders/${id}`
                    : `New Work Order: ${wo.wo.number}\nClient: ${wo.clientName} (${wo.siteName})\nDevice: ${wo.manufacturer} ${wo.model}\nS/N: ${wo.serialNumber}\nPriority: ${WORK_ORDER_PRIORITY_LABELS[wo.wo.priority]}\nFault: ${wo.wo.faultReport}\nLink: https://opht-maintenance-sys.vercel.app/work-orders/${id}`;
                  const waHref = buildWhatsAppWebUrl(wo.technicianPhone, waMessage);
                  if (waHref) {
                    return (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#25D366] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1EBE5D]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        {isAr
                          ? `إشعار ${wo.technicianName ?? "الفني"} (واتساب)`
                          : `Notify ${wo.technicianName ?? "Engineer"} (WhatsApp)`}
                      </a>
                    );
                  }
                  return null;
                })()}
                <Link
                  href={`/work-orders/${id}/report`}
                  target="_blank"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <FileText className="h-4 w-4 text-[#0F766E]" />
                  {isAr ? "تقرير الصيانة (PDF)" : "Service report (PDF)"}
                </Link>
              </div>
            }
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left column: clinical & asset facts */}
        <div className="space-y-5 lg:col-span-1">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Microscope className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-sm font-semibold text-slate-900">
                {isAr ? "بيانات الجهاز والعطل" : "Device & fault details"}
              </h2>
            </div>
            <dl className="space-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "الموديل" : "Model"}
                </dt>
                <dd className="font-medium text-slate-900">
                  {wo.manufacturer} {wo.model}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "الرقم التسلسلي" : "Serial number"}
                </dt>
                <dd className="font-mono text-xs text-slate-700">
                  {wo.serialNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "العميل والموقع" : "Client & site"}
                </dt>
                <dd className="text-slate-700">
                  {wo.clientName} — {wo.siteName}
                </dd>
              </div>
              <div className="border-t border-slate-100 pt-2.5">
                <dt className="text-xs text-slate-500">
                  {isAr ? "وصف العطل" : "Fault report"}
                </dt>
                <dd className="mt-1 whitespace-pre-wrap text-slate-800">
                  {wo.wo.faultReport}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-2.5">
                <div>
                  <dt className="text-xs text-slate-500">
                    {isAr ? "تاريخ الفتح" : "Opened"}
                  </dt>
                  <dd className="font-mono text-xs text-slate-700">
                    {wo.wo.openedAt.toISOString().slice(0, 16).replace("T", " ")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">
                    {isAr ? "المهندس المعيّن" : "Technician"}
                  </dt>
                  <dd className="text-slate-800">
                    {wo.technicianName ?? t("common.unassigned")}
                  </dd>
                </div>
              </div>
              {wo.wo.invoiceId && (
                <div className="border-t border-slate-100 pt-2.5">
                  <Link
                    href={`/invoices/${wo.wo.invoiceId}`}
                    className="text-xs font-medium text-[#0F766E] hover:underline"
                  >
                    {isAr ? "عرض الفاتورة المرتبطة" : "View linked invoice"}
                  </Link>
                </div>
              )}
            </dl>
          </Card>

          {canManage && (
            <Card className="space-y-4 p-5">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[#0F766E]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAr ? "التعيين وتغيير الحالة" : "Dispatch & status"}
                </h2>
              </div>
              <AssignForm
                workOrderId={id}
                technicians={technicians}
                currentTechnicianId={wo.wo.assignedTechnicianId}
              />
              <StatusForm
                workOrderId={id}
                nextStatuses={nextStatuses(wo.wo.status)}
              />
            </Card>
          )}

          <Card className="p-5">
            <ResolutionForm
              workOrderId={id}
              currentNotes={wo.wo.resolutionNotes}
            />
          </Card>

          {pm && (
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAr ? "قائمة الصيانة الوقائية" : "PM checklist"}:{" "}
                  {pm.templateName} (v{pm.templateVersion})
                </h2>
              </div>
              {pm.editable ? (
                <PmChecklistForm
                  workOrderId={id}
                  items={pm.items}
                  existing={pm.results}
                />
              ) : (
                <PmChecklistReadonly items={pm.items} results={pm.results} />
              )}
            </Card>
          )}

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[#0F766E]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAr ? "المعايرات" : "Calibrations"}
                </h2>
              </div>
              {canManage && (
                <Link
                  href={`/calibrations/new?workOrderId=${id}`}
                  className="text-xs font-medium text-[#0F766E] hover:underline"
                >
                  + {isAr ? "تسجيل معايرة" : "Record calibration"}
                </Link>
              )}
            </div>
            {woCalibrations.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isAr
                  ? "لا توجد معايرات مسجلة على أمر العمل هذا."
                  : "No calibrations recorded on this work order."}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {woCalibrations.map((cal) => (
                  <li
                    key={cal.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-700">
                          {cal.performedAt}
                        </span>
                        <StatusBadge
                          label={t(`status.${cal.result}`, cal.result)}
                          tone={statusTone(cal.result)}
                        />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {cal.standardName} · {cal.standardCertificateNumber}
                      </p>
                    </div>
                    <Link
                      href={`/calibrations/${cal.id}/certificate`}
                      className="shrink-0 text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      {isAr ? "الشهادة" : "Certificate"}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-[#0F766E]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAr ? "قطع الغيار المستخدمة" : "Parts used"}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {Math.floor(minutesTotal / 60)}h {minutesTotal % 60}m
              </span>
            </div>
            {parts.length > 0 ? (
              <ul className="divide-y divide-slate-100 text-sm text-slate-700">
                {parts.map((p) => (
                  <li key={p.id} className="flex justify-between py-2">
                    <span>
                      <span className="font-mono text-xs text-slate-500">
                        {p.quantity} ×
                      </span>{" "}
                      {p.partName}
                    </span>
                    <span className="font-mono text-xs font-medium text-slate-900">
                      {formatUsd(
                        (Number(p.unitCostUsd) * p.quantity).toFixed(2),
                      )}
                    </span>
                  </li>
                ))}
                <li className="flex justify-between pt-2.5 font-semibold text-slate-900">
                  <span>{isAr ? "إجمالي قطع الغيار" : "Parts total"}</span>
                  <span className="font-mono text-xs">
                    {formatUsd(partsTotal.toFixed(2))}
                  </span>
                </li>
              </ul>
            ) : (
              <p className="text-xs text-slate-500">
                {isAr ? "لا توجد قطع غيار مسجلة." : "No parts recorded."}
              </p>
            )}
            {canManage &&
              wo.wo.status !== "closed" &&
              wo.wo.status !== "invoiced" && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <PartForm
                    workOrderId={id}
                    catalogParts={catalogParts}
                    locations={activeLocations}
                  />
                </div>
              )}
          </Card>

          {/* Phase 2: Failure/Action Codes & IEC 62353 EST */}
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-sm font-semibold text-slate-900">
                {isAr
                  ? "رموز العطل واختبار السلامة الكهربائية (IEC 62353)"
                  : "Failure codes & Electrical Safety Test"}
              </h2>
            </div>
            <ComplianceEstForm
              workOrderId={id}
              failureCode={wo.wo.failureCode}
              actionCode={wo.wo.actionCode}
              estPerformed={wo.wo.estPerformed}
              estResult={wo.wo.estResult}
              estEarthResistanceOhm={wo.wo.estEarthResistanceOhm}
              estLeakageCurrentUa={wo.wo.estLeakageCurrentUa}
            />
          </Card>

          {/* Phase 2: Work Order Photos & Videos */}
          <Card className="space-y-4 p-5">
            <div className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-sm font-semibold text-slate-900">
                {isAr
                  ? "صور وفيديوهات الصيانة (قبل / بعد)"
                  : "Service photos & videos (before / after)"}
              </h2>
            </div>
            {canManage && <WorkOrderMediaUploader workOrderId={id} />}
            <MediaGallery items={woAttachments} />
          </Card>

          {/* Phase 2: Customer Digital Signature */}
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <PenTool className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-sm font-semibold text-slate-900">
                {isAr
                  ? "التوقيع الرقمي للعميل (يُدرج في تقرير PDF)"
                  : "Customer digital signature (embedded in Service Report PDF)"}
              </h2>
            </div>
            <CustomerSignaturePad
              workOrderId={id}
              existingName={wo.wo.customerSignerName}
              existingSignature={wo.wo.customerSignatureData}
              existingSignedAt={
                wo.wo.customerSignedAt
                  ? wo.wo.customerSignedAt
                      .toISOString()
                      .slice(0, 16)
                      .replace("T", " ")
                  : null
              }
            />
          </Card>
        </div>

        {/* Right column: activity & timeline */}
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <NoteForm workOrderId={id} />
            <div className="mt-4 border-t border-slate-100 pt-4">
              <TimeForm workOrderId={id} />
            </div>
          </Card>

          <Card>
            <CardHeader
              title={isAr ? "السجل الزمني" : "Activity timeline"}
              description={
                isAr
                  ? `${events.length} حدث مسجل`
                  : `${events.length} recorded events`
              }
            />
            <div className="p-5">
              <ul className="space-y-4">
                {events.map((e) => (
                  <li
                    key={e.event.id}
                    className="border-s-2 border-teal-200 ps-3.5"
                  >
                    <p className="text-sm text-slate-800">{eventLabel(e)}</p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">
                      {e.actorName ?? (isAr ? "النظام" : "System")} ·{" "}
                      {e.event.createdAt
                        .toISOString()
                        .slice(0, 16)
                        .replace("T", " ")}
                    </p>
                  </li>
                ))}
                {events.length === 0 && (
                  <li className="text-sm text-slate-500">
                    {isAr ? "لا توجد أحداث بعد." : "No events yet."}
                  </li>
                )}
              </ul>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
