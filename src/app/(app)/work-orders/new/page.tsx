import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, devices, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { WorkOrderForm } from "../work-order-form";

export default async function NewWorkOrderPage() {
  await requirePermission("devices:write");

  const deviceOptions = await db
    .select({
      id: devices.id,
      serialNumber: devices.serialNumber,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      clientName: clients.name,
      siteName: sites.name,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .orderBy(asc(clients.name), asc(sites.name));

  if (deviceOptions.length === 0) {
    redirect("/devices/new");
  }

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">New work order</h1>
      <div className="mt-4">
        <WorkOrderForm deviceOptions={deviceOptions} />
      </div>
    </div>
  );
}
