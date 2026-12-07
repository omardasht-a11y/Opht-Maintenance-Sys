import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  calibrationRecords,
  deviceModels,
  devices,
  referenceStandards,
  sites,
  clients,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { todayIso } from "@/lib/pm";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { CalibrationForm } from "../../calibration-form";

export default async function EditCalibrationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[record], deviceRows, standards, { t }] = await Promise.all([
    db
      .select()
      .from(calibrationRecords)
      .where(eq(calibrationRecords.id, id))
      .limit(1),
    db
      .select({
        id: devices.id,
        serialNumber: devices.serialNumber,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        siteName: sites.name,
        clientName: clients.name,
      })
      .from(devices)
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .orderBy(asc(clients.name), asc(deviceModels.manufacturer)),
    db.select().from(referenceStandards).orderBy(asc(referenceStandards.name)),
    getI18n(),
  ]);

  if (!record) notFound();

  const today = todayIso();

  return (
    <FormPageShell
      backHref="/calibrations"
      backLabel={t("nav.calibrations")}
      title={t("page.calibrations.edit")}
      maxWidth="max-w-4xl"
    >
      <CalibrationForm
        calibration={{
          id: record.id,
          deviceId: record.deviceId,
          referenceStandardId: record.referenceStandardId,
          result: record.result,
          performedAt: record.performedAt,
          nextDueDate: record.nextDueDate,
          ambientTempC: record.ambientTempC,
          relativeHumidityPct: record.relativeHumidityPct,
          notes: record.notes,
          measuredValues: record.measuredValues.map((v) => ({
            parameter: v.parameter,
            asFound: v.asFound ?? "",
            asLeft: v.asLeft ?? "",
            measured: v.measured,
            expected: v.expected ?? "",
            tolerance: v.tolerance ?? "",
          })),
        }}
        devices={deviceRows.map((d) => ({
          id: d.id,
          label: `${d.manufacturer} ${d.model} (S/N ${d.serialNumber}) — ${d.clientName} / ${d.siteName}`,
        }))}
        standards={standards.map((s) => ({
          id: s.id,
          label: `${s.name} — cert ${s.certificateNumber}, expires ${s.certificateExpiry}`,
          expired: s.certificateExpiry < today,
        }))}
      />
    </FormPageShell>
  );
}
