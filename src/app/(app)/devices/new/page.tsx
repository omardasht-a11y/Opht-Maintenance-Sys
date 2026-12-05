import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { DeviceForm } from "../device-form";

export default async function NewDevicePage() {
  await requirePermission("devices:write");

  const modelOptions = await db
    .select({
      id: deviceModels.id,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
    })
    .from(deviceModels)
    .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model));

  if (modelOptions.length === 0) {
    redirect("/device-models/new");
  }

  const siteOptions = await db
    .select({
      id: sites.id,
      name: sites.name,
      clientName: clients.name,
    })
    .from(sites)
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .orderBy(clients.name, sites.name);

  if (siteOptions.length === 0) {
    redirect("/sites/new");
  }

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Register device</h1>
      <div className="mt-4">
        <DeviceForm modelOptions={modelOptions} siteOptions={siteOptions} />
      </div>
    </div>
  );
}
