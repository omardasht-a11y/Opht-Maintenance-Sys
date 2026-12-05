import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, devices, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { DeviceForm } from "../../device-form";

export default async function EditDevicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [device] = await db
    .select()
    .from(devices)
    .where(eq(devices.id, id))
    .limit(1);
  if (!device) notFound();

  const modelOptions = await db
    .select({
      id: deviceModels.id,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
    })
    .from(deviceModels)
    .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model));

  const siteOptions = await db
    .select({
      id: sites.id,
      name: sites.name,
      clientName: clients.name,
    })
    .from(sites)
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .orderBy(clients.name, sites.name);

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        Edit device: {device.serialNumber}
      </h1>
      <div className="mt-4">
        <DeviceForm device={device} modelOptions={modelOptions} siteOptions={siteOptions} />
      </div>
    </div>
  );
}
