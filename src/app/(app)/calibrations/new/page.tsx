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
import { todayIso } from "@/lib/pm";
import { CalibrationForm } from "../calibration-form";

export default async function NewCalibrationPage({
  searchParams,
}: {
  searchParams: Promise<{ deviceId?: string; workOrderId?: string }>;
}) {
  await requirePermission("devices:write");
  const { deviceId, workOrderId } = await searchParams;

  const [deviceRows, standards] = await Promise.all([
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
    db
      .select()
      .from(referenceStandards)
      .orderBy(asc(referenceStandards.name)),
  ]);

  if (deviceRows.length === 0) redirect("/devices/new");
  if (standards.length === 0) redirect("/reference-standards/new");

  const today = todayIso();

  let lockedWorkOrderNumber: string | null = null;
  let defaultDeviceId: string | null = deviceId ?? null;
  if (workOrderId) {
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
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        Record calibration
      </h1>
      <div className="mt-4">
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
      </div>
    </div>
  );
}
