import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, Pencil, FileSignature, Microscope } from "lucide-react";
import { db } from "@/db";
import {
  clients,
  contractDevices,
  contracts,
  deviceModels,
  devices,
  sites,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { can } from "@/lib/rbac";
import { dueContractFees } from "@/lib/billing";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { ContractActions } from "./contract-actions";
import { AddDeviceForm } from "./add-device-form";
import { RemoveDeviceButton } from "./remove-device-button";

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("billing:read");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

  const [contract] = await db
    .select({
      id: contracts.id,
      clientId: contracts.clientId,
      number: contracts.number,
      title: contracts.title,
      status: contracts.status,
      startDate: contracts.startDate,
      endDate: contracts.endDate,
      billingIntervalMonths: contracts.billingIntervalMonths,
      defaultPeriodicFeeUsd: contracts.defaultPeriodicFeeUsd,
      laborRateUsd: contracts.laborRateUsd,
      coverageTier: contracts.coverageTier,
      slaResponseHours: contracts.slaResponseHours,
      slaResolutionHours: contracts.slaResolutionHours,
      notes: contracts.notes,
      clientName: clients.name,
    })
    .from(contracts)
    .innerJoin(clients, eq(contracts.clientId, clients.id))
    .where(eq(contracts.id, id))
    .limit(1);
  if (!contract) notFound();

  const covered = await db
    .select({
      id: contractDevices.id,
      deviceId: contractDevices.deviceId,
      periodicFeeUsd: contractDevices.periodicFeeUsd,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
    })
    .from(contractDevices)
    .innerJoin(devices, eq(contractDevices.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(contractDevices.contractId, id))
    .orderBy(asc(devices.serialNumber));

  const editable =
    can(user.role, "billing:write") && contract.status !== "terminated";

  const [availableDevices, dueFees] = await Promise.all([
    editable
      ? db
          .select({
            id: devices.id,
            manufacturer: deviceModels.manufacturer,
            model: deviceModels.model,
            serialNumber: devices.serialNumber,
            siteName: sites.name,
          })
          .from(devices)
          .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
          .innerJoin(sites, eq(devices.siteId, sites.id))
          .where(and(eq(sites.clientId, contract.clientId)))
      : Promise.resolve([]),
    contract.status === "active" ? dueContractFees(id) : Promise.resolve([]),
  ]);

  const coveredIds = new Set(covered.map((c) => c.deviceId));
  const addable = availableDevices
    .filter((d) => !coveredIds.has(d.id))
    .map((d) => ({
      id: d.id,
      label: `${d.manufacturer} ${d.model} (S/N ${d.serialNumber}) — ${d.siteName}`,
    }));

  const totalPerInterval = covered.reduce(
    (sum, c) => sum + Number(c.periodicFeeUsd),
    0,
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/contracts"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.contracts")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={`${contract.number} — ${contract.title}`}
            subtitle={`${contract.clientName} · ${contract.startDate}${contract.endDate ? ` → ${contract.endDate}` : " → open"} · ${isAr ? `فوترة كل ${contract.billingIntervalMonths} أشهر` : `billed every ${contract.billingIntervalMonths} months`}`}
            badge={
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge
                  label={t(`status.${contract.status}`, contract.status)}
                  tone={statusTone(contract.status)}
                />
                <StatusBadge
                  label={
                    contract.coverageTier === "comprehensive"
                      ? isAr
                        ? "شامل (قطع + عمل + وقائي)"
                        : "Comprehensive"
                      : contract.coverageTier === "labor_pm"
                        ? isAr
                          ? "عمل + وقائي"
                          : "Labor + PM"
                        : isAr
                          ? "وقائي فقط"
                          : "PM Only"
                  }
                  tone="teal"
                  dot={false}
                />
                <StatusBadge
                  label={`SLA ${contract.slaResponseHours}h / ${contract.slaResolutionHours}h`}
                  tone="info"
                  dot={false}
                />
              </div>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {editable && (
                  <Link
                    href={`/contracts/${id}/edit`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {t("common.edit")}
                  </Link>
                )}
                {can(user.role, "billing:write") && (
                  <ContractActions contractId={id} status={contract.status} />
                )}
              </div>
            }
          />
        </div>
      </div>

      {/* Contract financial summary */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <FileSignature className="h-4 w-4 text-[#0F766E]" />
          <h2 className="text-sm font-semibold text-slate-900">
            {isAr ? "ملخص شروط العقد" : "Contract terms summary"}
          </h2>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "الرسوم الدورية الافتراضية" : "Default periodic fee"}
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900">
              {contract.defaultPeriodicFeeUsd} USD
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "تعرفة ساعة العمل المخصصة" : "Labor rate override"}
            </dt>
            <dd className="mt-0.5 font-mono text-slate-900">
              {contract.laborRateUsd
                ? `${contract.laborRateUsd} USD/hr`
                : isAr
                  ? "التعرفة الافتراضية"
                  : "Default labor rate"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "الإجمالي لكل دورة" : "Total per interval"}
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#0F766E]">
              {totalPerInterval.toFixed(2)} USD
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "الأجهزة المشمولة" : "Covered devices"}
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900">
              {covered.length}
            </dd>
          </div>
        </dl>
        {contract.notes && (
          <p className="mt-4 border-t border-slate-100 pt-3 whitespace-pre-line text-sm text-slate-600">
            {contract.notes}
          </p>
        )}
      </Card>

      {/* Covered devices */}
      <Card>
        <CardHeader
          title={
            isAr
              ? `الأجهزة المشمولة بالعقد (${covered.length})`
              : `Covered devices (${covered.length})`
          }
        />
        {covered.length === 0 ? (
          <EmptyState
            icon={<Microscope className="h-5 w-5" />}
            title={isAr ? "لا توجد أجهزة مشمولة بعد" : "No devices covered yet"}
            description={
              isAr
                ? "أضف جهازاً واحداً على الأقل قبل تفعيل العقد."
                : "Add at least one device before activating this contract."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 text-start">
                    {isAr ? "الجهاز" : "Device"}
                  </th>
                  <th className="px-4 py-3 text-start">
                    {isAr ? "الموقع" : "Site"}
                  </th>
                  <th className="px-4 py-3 text-start">
                    {isAr ? "الرسوم / الدورة" : "Fee / interval"}
                  </th>
                  <th className="px-4 py-3 text-end">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {covered.map((row) => (
                  <tr
                    key={row.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/devices/${row.deviceId}/edit`}
                        className="font-medium text-[#0B2545] hover:text-[#0F766E] hover:underline"
                      >
                        {row.manufacturer} {row.model}
                      </Link>
                      <span className="ms-2 font-mono text-xs text-slate-500">
                        SN {row.serialNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.siteName}</td>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                      {row.periodicFeeUsd} USD
                    </td>
                    <td className="px-4 py-3 text-end">
                      {editable && <RemoveDeviceButton id={row.id} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {editable && (
          <div className="border-t border-slate-100 p-4">
            <AddDeviceForm
              contractId={id}
              devices={addable}
              defaultFee={contract.defaultPeriodicFeeUsd}
            />
          </div>
        )}
      </Card>

      {/* Unbilled fee periods */}
      {contract.status === "active" && (
        <Card>
          <CardHeader
            title={isAr ? "الفترات غير المفوترة" : "Unbilled fee periods"}
            description={
              isAr
                ? `الفترات المنقضية التي لم تُغطَّ بفاتورة بعد للعميل ${contract.clientName}.`
                : `Fully elapsed intervals not yet covered by a non-void invoice for ${contract.clientName}.`
            }
          />
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 text-start">
                    {isAr ? "الجهاز" : "Device"}
                  </th>
                  <th className="px-4 py-3 text-start">
                    {isAr ? "الفترة" : "Period"}
                  </th>
                  <th className="px-4 py-3 text-end">
                    {isAr ? "الرسوم" : "Fee"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dueFees.map((fee, i) => (
                  <tr
                    key={`${fee.deviceId}-${fee.periodStart}-${i}`}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {fee.deviceLabel}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {fee.periodStart} → {fee.periodEnd}
                    </td>
                    <td className="px-4 py-3 text-end font-mono text-xs font-medium text-slate-900">
                      {fee.periodicFeeUsd} USD
                    </td>
                  </tr>
                ))}
                {dueFees.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      {isAr ? "لا توجد رسوم مستحقة حالياً." : "Nothing due right now."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
