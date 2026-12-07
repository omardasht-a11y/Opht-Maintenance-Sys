import Link from "next/link";
import { eq } from "drizzle-orm";
import { ArrowLeft, Microscope, Plus } from "lucide-react";
import { db } from "@/db";
import { deviceModels, devices, sites } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { buttonClass } from "@/lib/form-state";
import { NewTicketForm, type PortalTicketDevice } from "./new-ticket-form";

export default async function NewPortalTicketPage({
  searchParams,
}: {
  searchParams: Promise<{ deviceId?: string }>;
}) {
  const [user, { locale, t }, sp] = await Promise.all([
    requirePortalUser(),
    getI18n(),
    searchParams,
  ]);
  const isAr = locale === "ar";

  const rows = await db
    .select({
      id: devices.id,
      serialNumber: devices.serialNumber,
      status: devices.status,
      assetTag: devices.assetTag,
      udi: devices.udi,
      softwareVersion: devices.softwareVersion,
      department: devices.department,
      roomLocation: devices.roomLocation,
      riskClass: devices.riskClass,
      ownershipType: devices.ownershipType,
      supplierVendor: devices.supplierVendor,
      installationDate: devices.installationDate,
      purchaseDate: devices.purchaseDate,
      warrantyUntil: devices.warrantyUntil,
      endOfSupportDate: devices.endOfSupportDate,
      notes: devices.notes,
      siteName: sites.name,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      category: deviceModels.category,
      gmdnCode: deviceModels.gmdnCode,
      recommendedPmIntervalDays: deviceModels.recommendedPmIntervalDays,
      calibrationIntervalDays: deviceModels.calibrationIntervalDays,
      electricalSafetyStandard: deviceModels.electricalSafetyStandard,
      expectedLifespanYears: deviceModels.expectedLifespanYears,
      modelNotes: deviceModels.notes,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(sites.clientId, user.clientId))
    .orderBy(sites.name, devices.serialNumber);

  const deviceOptions: PortalTicketDevice[] = rows.map((d) => ({
    ...d,
    label: `${d.manufacturer} ${d.model} — SN ${d.serialNumber} (${d.siteName})`,
  }));

  const initialDeviceId =
    sp.deviceId && deviceOptions.some((d) => d.id === sp.deviceId)
      ? sp.deviceId
      : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/portal/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545] dark:hover:text-teal-300"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.portal.tickets")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={t("page.portal.tickets.new")}
            subtitle={
              isAr
                ? "اختر الجهاز المتأثر لعرض كامل بياناته، وصف العطل، وأرفق صوراً أو فيديو (حتى 6 ملفات)؛ سيتم إشعار فريق الصيانة فوراً."
                : "Select the affected device to verify its full specifications, describe the fault, and attach photos or video (up to 6 files). Our service team is notified immediately."
            }
          />
        </div>
      </div>

      <Card className="p-6 sm:p-8 [&>form]:max-w-none">
        {deviceOptions.length === 0 ? (
          <EmptyState
            icon={<Microscope className="h-5 w-5" />}
            title={
              isAr
                ? "لا توجد أجهزة مسجلة لمنشأتك بعد"
                : "No devices registered for your organization yet"
            }
            description={
              isAr
                ? "يرجى تسجيل الجهاز أولاً قبل فتح بلاغ عطل حتى يتمكن فريق الصيانة من تحديد الطراز والرقم التسلسلي."
                : "Please register a device first before reporting an issue so our service team can identify the model and serial number."
            }
            action={
              <Link href="/portal/devices/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {isAr ? "تسجيل جهاز جديد" : "Register a device"}
              </Link>
            }
          />
        ) : (
          <NewTicketForm
            deviceOptions={deviceOptions}
            initialDeviceId={initialDeviceId}
          />
        )}
      </Card>
    </div>
  );
}
