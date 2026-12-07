import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceModels, sites } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { PortalDeviceForm } from "./portal-device-form";

export default async function NewPortalDevicePage() {
  const [user, { locale, t }] = await Promise.all([
    requirePortalUser(),
    getI18n(),
  ]);
  const isAr = locale === "ar";

  const [modelOptions, siteOptions] = await Promise.all([
    db
      .select({
        id: deviceModels.id,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        category: deviceModels.category,
        gmdnCode: deviceModels.gmdnCode,
        defaultRiskClass: deviceModels.defaultRiskClass,
        recommendedPmIntervalDays: deviceModels.recommendedPmIntervalDays,
        calibrationIntervalDays: deviceModels.calibrationIntervalDays,
        electricalSafetyStandard: deviceModels.electricalSafetyStandard,
        expectedLifespanYears: deviceModels.expectedLifespanYears,
        notes: deviceModels.notes,
      })
      .from(deviceModels)
      .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model)),
    db
      .select({ id: sites.id, name: sites.name })
      .from(sites)
      .where(eq(sites.clientId, user.clientId))
      .orderBy(asc(sites.name)),
  ]);

  return (
    <FormPageShell
      backHref="/portal/devices"
      backLabel={t("nav.portal.devices")}
      title={t("page.devices.new")}
      subtitle={
        isAr
          ? "سجّل جهاز طب عيون جديد في منشأتك؛ سيظهر تلقائياً لفريق شركة الصيانة."
          : "Register an ophthalmic instrument at your facility. It will immediately appear for your maintenance company."
      }
      maxWidth="max-w-3xl"
    >
      <PortalDeviceForm modelOptions={modelOptions} siteOptions={siteOptions} />
    </FormPageShell>
  );
}
