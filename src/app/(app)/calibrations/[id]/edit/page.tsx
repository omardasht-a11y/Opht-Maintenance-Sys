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
import { todayIso } from "@/lib/pm";
import { CalibrationForm } from "../../calibration-form";

export default async function EditCalibrationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [record] = await db
    .select()
    .from(calibrationRecords)
    .where(eq(calibrationRecords.id, id))
    .limit(1);

  if (!record) {
    return <p className="text-sm text-gray-600">Calibration record not found.</p>;
  }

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

  const today = todayIso();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Edit calibration</h1>
      <div className="mt-4">
        <CalibrationForm
          calibration={{
            id: record.id,
            deviceId: record.deviceId,
            referenceStandardId: record.referenceStandardId,
            result: record.result,
            performedAt: record.performedAt,
            nextDueDate: record.nextDueDate,
            notes: record.notes,
            measuredValues: record.measuredValues.map((v) => ({
              parameter: v.parameter,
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
      </div>
    </div>
  );
}
