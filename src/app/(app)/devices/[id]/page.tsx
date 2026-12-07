import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  Package,
  Pencil,
  Wrench,
  Gauge,
  CalendarClock,
  FileSignature,
  FileText,
  Microscope,
} from "lucide-react";
import { db } from "@/db";
import {
  calibrationRecords,
  clients,
  contractDevices,
  contracts,
  deviceModelParts,
  deviceModels,
  devices,
  parts,
  pmPlans,
  pmSchedules,
  pmTemplates,
  referenceStandards,
  sites,
  workOrderParts,
  workOrders,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import {
  DEVICE_CATEGORY_LABELS,
  DEVICE_OWNERSHIP_LABELS,
  DEVICE_RISK_CLASS_LABELS,
  DEVICE_STATUS_LABELS,
} from "@/lib/labels";
import { WORK_ORDER_STATUS_LABELS } from "@/lib/work-orders";
import { deriveScheduleStatus, PM_SCHEDULE_STATUS_LABELS } from "@/lib/pm";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { DeviceQrLabel } from "@/components/ui/device-qr-label";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";

export default async function DeviceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [user, { id }, { locale, t, tr }] = await Promise.all([
    requirePermission("devices:read"),
    params,
    getI18n(),
  ]);
  if (!isUuid(id)) notFound();
  const isAr = locale === "ar";
  const canWrite = can(user.role, "devices:write");

  const [device] = await db
    .select({
      device: devices,
      model: deviceModels,
      siteName: sites.name,
      siteCity: sites.city,
      clientId: clients.id,
      clientName: clients.name,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .where(eq(devices.id, id))
    .limit(1);

  if (!device) notFound();

  const [woRows, calRows, pmRows, contractRows, bomRows, replacedParts] =
    await Promise.all([
    db
      .select({
        id: workOrders.id,
        number: workOrders.number,
        type: workOrders.type,
        priority: workOrders.priority,
        status: workOrders.status,
        faultReport: workOrders.faultReport,
        openedAt: workOrders.openedAt,
      })
      .from(workOrders)
      .where(eq(workOrders.deviceId, id))
      .orderBy(desc(workOrders.openedAt))
      .limit(20),
    db
      .select({
        id: calibrationRecords.id,
        result: calibrationRecords.result,
        performedAt: calibrationRecords.performedAt,
        nextDueDate: calibrationRecords.nextDueDate,
        standardName: referenceStandards.name,
        certNo: calibrationRecords.standardCertificateNumber,
      })
      .from(calibrationRecords)
      .innerJoin(
        referenceStandards,
        eq(calibrationRecords.referenceStandardId, referenceStandards.id),
      )
      .where(eq(calibrationRecords.deviceId, id))
      .orderBy(desc(calibrationRecords.performedAt))
      .limit(15),
    db
      .select({
        id: pmSchedules.id,
        dueDate: pmSchedules.dueDate,
        templateName: pmTemplates.name,
        workOrderId: workOrders.id,
        workOrderNumber: workOrders.number,
        workOrderStatus: workOrders.status,
      })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
      .leftJoin(workOrders, eq(pmSchedules.workOrderId, workOrders.id))
      .where(eq(pmSchedules.deviceId, id))
      .orderBy(desc(pmSchedules.dueDate))
      .limit(10),
    db
      .select({
        contractId: contracts.id,
        number: contracts.number,
        title: contracts.title,
        status: contracts.status,
        startDate: contracts.startDate,
        endDate: contracts.endDate,
        periodicFeeUsd: contractDevices.periodicFeeUsd,
      })
      .from(contractDevices)
      .innerJoin(contracts, eq(contractDevices.contractId, contracts.id))
      .where(eq(contractDevices.deviceId, id))
      .orderBy(desc(contracts.startDate)),
    db
      .select({
        id: parts.id,
        name: parts.name,
        partNumber: parts.partNumber,
        unitCostUsd: parts.unitCostUsd,
        note: deviceModelParts.note,
      })
      .from(deviceModelParts)
      .innerJoin(parts, eq(deviceModelParts.partId, parts.id))
      .where(eq(deviceModelParts.modelId, device.model.id))
      .orderBy(asc(parts.name)),
    db
      .select({
        id: workOrderParts.id,
        partName: workOrderParts.partName,
        quantity: workOrderParts.quantity,
        unitCostUsd: workOrderParts.unitCostUsd,
        createdAt: workOrderParts.createdAt,
        workOrderId: workOrders.id,
        workOrderNumber: workOrders.number,
      })
      .from(workOrderParts)
      .innerJoin(workOrders, eq(workOrderParts.workOrderId, workOrders.id))
      .where(eq(workOrders.deviceId, id))
      .orderBy(desc(workOrderParts.createdAt))
      .limit(50),
  ]);

  const d = device.device;
  const m = device.model;

  const todayIso = new Date().toISOString().slice(0, 10);
  let warrantyBadge: {
    label: string;
    tone: "success" | "warning" | "danger" | "neutral";
  } | null = null;
  if (d.warrantyUntil) {
    const diffDays = Math.round(
      (new Date(`${d.warrantyUntil}T00:00:00Z`).getTime() -
        new Date(`${todayIso}T00:00:00Z`).getTime()) /
        (1000 * 60 * 60 * 24),
    );
    if (diffDays < 0) {
      warrantyBadge = {
        label: isAr ? "منتهي الضمان" : "Warranty expired",
        tone: "danger",
      };
    } else if (diffDays <= 60) {
      warrantyBadge = {
        label: isAr
          ? `الضمان ينتهي خلال ${diffDays} يوم`
          : `Warranty expires in ${diffDays}d`,
        tone: "warning",
      };
    } else {
      warrantyBadge = {
        label: isAr
          ? `تحت الضمان حتى ${d.warrantyUntil}`
          : `Under warranty until ${d.warrantyUntil}`,
        tone: "success",
      };
    }
  }
  const replacedPartsTotal = replacedParts.reduce(
    (s, p) => s + Number(p.unitCostUsd) * p.quantity,
    0,
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/devices"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.devices")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={`${m.manufacturer} ${m.model}`}
            subtitle={`S/N ${d.serialNumber}${d.assetTag ? ` · ${d.assetTag}` : ""} · ${device.clientName} — ${device.siteName}`}
            badge={
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={DEVICE_STATUS_LABELS[d.status]}
                  tone={statusTone(d.status)}
                />
                <StatusBadge
                  label={DEVICE_CATEGORY_LABELS[m.category]}
                  tone="teal"
                  dot={false}
                />
                {d.riskClass && (
                  <StatusBadge
                    label={DEVICE_RISK_CLASS_LABELS[d.riskClass]}
                    tone="info"
                    dot={false}
                  />
                )}
                {warrantyBadge && (
                  <StatusBadge
                    label={warrantyBadge.label}
                    tone={warrantyBadge.tone}
                    dot={false}
                  />
                )}
              </div>
            }
            actions={
              canWrite ? (
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/devices/${id}/edit`}
                    className={buttonSecondaryClass}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {tr("Edit")}
                  </Link>
                  <Link
                    href={`/calibrations/new?deviceId=${id}`}
                    className={buttonSecondaryClass}
                  >
                    <Gauge className="h-4 w-4 text-[#0F766E]" />
                    {tr("Record calibration")}
                  </Link>
                  <Link href="/work-orders/new" className={buttonClass}>
                    <Wrench className="h-4 w-4" />
                    {tr("New work order")}
                  </Link>
                </div>
              ) : undefined
            }
          />
        </div>
      </div>

      {/* QR Asset Label */}
      <DeviceQrLabel
        deviceId={d.id}
        deviceName={`${m.manufacturer} ${m.model}`}
        serialNumber={d.serialNumber}
        assetTag={d.assetTag}
        clientName={device.clientName}
        siteName={device.siteName}
      />

      {/* OEM Manuals & Compatible Spare Parts (BOM) */}
      {(m.operatorManualUrl || m.serviceManualUrl || bomRows.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-2">
          {(m.operatorManualUrl || m.serviceManualUrl) && (
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#0F766E]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAr ? "أدلة الشركة المصنعة (OEM)" : "OEM Documentation Library"}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {m.operatorManualUrl && (
                  <a
                    href={m.operatorManualUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonSecondaryClass}
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                    {isAr ? "دليل التشغيل" : "Operator manual"}
                  </a>
                )}
                {m.serviceManualUrl && (
                  <a
                    href={m.serviceManualUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonSecondaryClass}
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#0F766E]" />
                    {isAr ? "دليل الصيانة الفنية" : "Service manual"}
                  </a>
                )}
              </div>
            </Card>
          )}

          {bomRows.length > 0 && (
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <Package className="h-4 w-4 text-[#0F766E]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAr
                    ? `قطع الغيار المتوافقة (${bomRows.length})`
                    : `Compatible spare parts (BOM) (${bomRows.length})`}
                </h2>
              </div>
              <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {bomRows.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {p.name}
                      </span>
                      <span className="ms-2 font-mono text-slate-500">
                        {p.partNumber}
                      </span>
                      {p.note && (
                        <span className="ms-2 text-slate-400">· {p.note}</span>
                      )}
                    </div>
                    {p.unitCostUsd && (
                      <span className="shrink-0 font-mono text-slate-600 dark:text-slate-300">
                        {Number(p.unitCostUsd).toFixed(2)} USD
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {/* 360° Asset Specifications */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <Microscope className="h-4 w-4 text-[#0F766E]" />
          <h2 className="text-sm font-semibold text-slate-900">
            {isAr ? "بطاقة الأصل والمواصفات الإكلينيكية" : "Clinical Asset Profile"}
          </h2>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">{tr("Serial number")}</dt>
            <dd className="mt-0.5 font-mono text-xs font-semibold text-slate-900">
              {d.serialNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Asset ID / Tag")}</dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-800">
              {d.assetTag ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("UDI")}</dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-800">
              {d.udi ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {tr("Software / firmware version")}
            </dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-800">
              {d.softwareVersion ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Department")}</dt>
            <dd className="mt-0.5 text-slate-800">{d.department ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Room / bay")}</dt>
            <dd className="mt-0.5 text-slate-800">{d.roomLocation ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Ownership type")}</dt>
            <dd className="mt-0.5 text-slate-800">
              {d.ownershipType
                ? tr(DEVICE_OWNERSHIP_LABELS[d.ownershipType])
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Supplier / vendor")}</dt>
            <dd className="mt-0.5 text-slate-800">
              {d.supplierVendor ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Purchase date")}</dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-800">
              {d.purchaseDate ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Installation date")}</dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-800">
              {d.installationDate ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{tr("Warranty until")}</dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-800">
              {d.warrantyUntil ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {tr("End of support (EOS)")}
            </dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-800">
              {d.endOfSupportDate ?? "—"}
            </dd>
          </div>
        </dl>
        {d.notes && (
          <p className="mt-4 border-t border-slate-100 pt-3 whitespace-pre-wrap text-sm text-slate-600">
            {d.notes}
          </p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Work Order History */}
        <Card>
          <CardHeader
            title={
              isAr
                ? `سجل أوامر العمل (${woRows.length})`
                : `Work order history (${woRows.length})`
            }
          />
          {woRows.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              {tr("No work orders found")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {woRows.map((wo) => (
                <li
                  key={wo.id}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/work-orders/${wo.id}`}
                      className="font-mono text-xs font-semibold text-[#0B2545] hover:text-[#0F766E] hover:underline"
                    >
                      {wo.number}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      {wo.faultReport}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge
                      label={WORK_ORDER_STATUS_LABELS[wo.status]}
                      tone={statusTone(wo.status)}
                    />
                    <Link
                      href={`/work-orders/${wo.id}/report`}
                      target="_blank"
                      className="text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      PDF
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Calibration History */}
        <Card>
          <CardHeader
            title={
              isAr
                ? `سجل المعايرات (${calRows.length})`
                : `Calibration records (${calRows.length})`
            }
          />
          {calRows.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              {tr("No calibration records yet")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {calRows.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium text-slate-900">
                        {c.performedAt}
                      </span>
                      <StatusBadge
                        label={c.result === "pass" ? "Pass" : "Fail"}
                        tone={statusTone(c.result)}
                      />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {c.standardName} · {c.certNo}
                      {c.nextDueDate ? ` · ${tr("Next due")}: ${c.nextDueDate}` : ""}
                    </p>
                  </div>
                  <Link
                    href={`/calibrations/${c.id}/certificate`}
                    target="_blank"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    PDF
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* PM Schedule */}
        <Card>
          <CardHeader
            title={
              isAr
                ? `جدول الصيانة الوقائية (${pmRows.length})`
                : `PM schedule (${pmRows.length})`
            }
          />
          {pmRows.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              {tr("No PM occurrences found")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {pmRows.map((p) => {
                const derived = deriveScheduleStatus({
                  dueDate: p.dueDate,
                  workOrderStatus: p.workOrderStatus,
                });
                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-4 w-4 text-slate-400" />
                      <div>
                        <div className="font-mono text-xs font-medium text-slate-900">
                          {p.dueDate}
                        </div>
                        <div className="text-xs text-slate-500">
                          {p.templateName}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={PM_SCHEDULE_STATUS_LABELS[derived]}
                        tone={statusTone(derived)}
                      />
                      {p.workOrderId && (
                        <Link
                          href={`/work-orders/${p.workOrderId}`}
                          className="font-mono text-xs text-[#0F766E] hover:underline"
                        >
                          {p.workOrderNumber}
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Contracts */}
        <Card>
          <CardHeader
            title={
              isAr
                ? `تغطية العقود (${contractRows.length})`
                : `Contract coverage (${contractRows.length})`
            }
          />
          {contractRows.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              {tr("No contracts yet")}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {contractRows.map((c) => (
                <li
                  key={c.contractId}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="flex items-center gap-2">
                    <FileSignature className="h-4 w-4 text-slate-400" />
                    <div>
                      <Link
                        href={`/contracts/${c.contractId}`}
                        className="font-medium text-[#0B2545] hover:text-[#0F766E] hover:underline"
                      >
                        {c.number} — {c.title}
                      </Link>
                      <div className="font-mono text-xs text-slate-500">
                        {c.startDate} → {c.endDate ?? "open"} ·{" "}
                        {c.periodicFeeUsd} USD
                      </div>
                    </div>
                  </div>
                  <StatusBadge label={c.status} tone={statusTone(c.status)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Replaced Spare Parts History */}
      <Card>
        <CardHeader
          title={
            isAr
              ? `سجل قطع الغيار المستبدلة على هذا الجهاز (${replacedParts.length})`
              : `Replaced spare parts history (${replacedParts.length})`
          }
          description={
            replacedParts.length > 0
              ? isAr
                ? `إجمالي تكلفة القطع المستبدلة: ${replacedPartsTotal.toFixed(2)} دولار`
                : `Total replaced parts cost: ${replacedPartsTotal.toFixed(2)} USD`
              : undefined
          }
        />
        {replacedParts.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            {isAr
              ? "لم يتم استبدال أي قطع غيار على هذا الجهاز حتى الآن."
              : "No spare parts have been replaced on this device yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5 text-start">
                    {isAr ? "التاريخ" : "Date"}
                  </th>
                  <th className="px-5 py-2.5 text-start">
                    {isAr ? "أمر العمل" : "Work order"}
                  </th>
                  <th className="px-5 py-2.5 text-start">
                    {isAr ? "قطعة الغيار" : "Part"}
                  </th>
                  <th className="px-5 py-2.5 text-end">
                    {isAr ? "الكمية" : "Qty"}
                  </th>
                  <th className="px-5 py-2.5 text-end">
                    {isAr ? "التكلفة" : "Cost"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {replacedParts.map((p) => (
                  <tr key={p.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-500">
                      {p.createdAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <Link
                        href={`/work-orders/${p.workOrderId}`}
                        className="font-mono text-xs font-semibold text-[#0F766E] hover:underline"
                      >
                        {p.workOrderNumber}
                      </Link>
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {p.partName}
                    </td>
                    <td className="px-5 py-3 text-end font-mono text-xs text-slate-700">
                      {p.quantity}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-end font-mono text-xs font-semibold text-slate-900">
                      {(Number(p.unitCostUsd) * p.quantity).toFixed(2)}{" "}
                      {isAr ? "دولار" : "USD"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
