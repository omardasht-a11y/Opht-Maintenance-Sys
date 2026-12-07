import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { DeviceForm } from "../device-form";

export default async function NewDevicePage() {
  await requirePermission("devices:write");

  const [modelOptions, siteOptions, { t }] = await Promise.all([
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
      .select({
        id: sites.id,
        name: sites.name,
        clientName: clients.name,
      })
      .from(sites)
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .orderBy(clients.name, sites.name),
    getI18n(),
  ]);

  if (modelOptions.length === 0) redirect("/device-models/new");
  if (siteOptions.length === 0) redirect("/sites/new");

  return (
    <FormPageShell
      backHref="/devices"
      backLabel={t("nav.devices")}
      title={t("page.devices.new")}
      maxWidth="max-w-3xl"
    >
      <DeviceForm modelOptions={modelOptions} siteOptions={siteOptions} />
    </FormPageShell>
  );
}
