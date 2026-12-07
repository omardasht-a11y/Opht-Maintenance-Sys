import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, devices, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { DeviceForm } from "../../device-form";

export default async function EditDevicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[device], modelOptions, siteOptions, { t }] = await Promise.all([
    db.select().from(devices).where(eq(devices.id, id)).limit(1),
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
  if (!device) notFound();

  return (
    <FormPageShell
      backHref="/devices"
      backLabel={t("nav.devices")}
      title={`${t("page.devices.edit")}: ${device.serialNumber}`}
      maxWidth="max-w-3xl"
    >
      <DeviceForm
        device={device}
        modelOptions={modelOptions}
        siteOptions={siteOptions}
      />
    </FormPageShell>
  );
}
