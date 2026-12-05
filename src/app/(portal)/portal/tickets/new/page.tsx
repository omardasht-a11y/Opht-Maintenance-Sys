import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceModels, devices, sites } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { NewTicketForm } from "./new-ticket-form";

export default async function NewPortalTicketPage() {
  const user = await requirePortalUser();

  const deviceOptions = await db
    .select({
      id: devices.id,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
    })
    .from(devices)
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(and(eq(sites.clientId, user.clientId)))
    .orderBy(sites.name, devices.serialNumber);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-lg font-semibold text-gray-900">
        New maintenance ticket
      </h1>
      <p className="mt-1 text-sm text-gray-600">
        Describe the problem and attach up to 5 photos. Our service team is
        notified immediately.
      </p>
      <div className="mt-4">
        <NewTicketForm
          deviceOptions={deviceOptions.map((d) => ({
            id: d.id,
            label: `${d.manufacturer} ${d.model} — SN ${d.serialNumber} (${d.siteName})`,
          }))}
        />
      </div>
    </div>
  );
}
