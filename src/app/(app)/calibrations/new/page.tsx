import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  deviceModels,
  devices,
  referenceStandards,
  sites,
  clients,
  workOrders,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { todayIso } from "@/lib/pm";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { CalibrationForm } from "../calibration-form";

export default async function NewCalibrationPage({
  searchParams,
}: {
  searchParams: Promise<{ deviceId?: string; workOrderId?: string }>;
}) {
  await requirePermission("devices:write");
  const [{ deviceId, workOrderId }, deviceRows, standards, { t }] =
    await Promise.all([
      searchParams,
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

  if (deviceRows.length === 0) redirect("/devices/new");
  if (standards.length === 0) redirect("/reference-standards/new");

  const today = todayIso();

  let lockedWorkOrderNumber: string | null = null;
  let defaultDeviceId: string | null = deviceId ?? null;
  if (workOrderId && isUuid(workOrderId)) {
    const [wo] = await db
      .select({ number: workOrders.number, deviceId: workOrders.deviceId })
      .from(workOrders)
      .where(eq(workOrders.id, workOrderId))
      .limit(1);
    if (wo) {
      lockedWorkOrderNumber = wo.number;
      defaultDeviceId = defaultDeviceId ?? wo.deviceId;
    }
  }

  return (
    <FormPageShell
      backHref="/calibrations"
      backLabel={t("nav.calibrations")}
      title={t("page.calibrations.new")}
      maxWidth="max-w-4xl"
    >
      <CalibrationForm
        devices={deviceRows.map((d) => ({
          id: d.id,
          label: `${d.manufacturer} ${d.model} (S/N ${d.serialNumber}) — ${d.clientName} / ${d.siteName}`,
        }))}
        standards={standards.map((s) => ({
          id: s.id,
          label: `${s.name} — cert ${s.certificateNumber}, expires ${s.certificateExpiry}`,
          expired: s.certificateExpiry < today,
        }))}
        workOrderId={workOrderId ?? null}
        lockedWorkOrderNumber={lockedWorkOrderNumber}
        defaultDeviceId={defaultDeviceId}
      />
    </FormPageShell>
  );
}
