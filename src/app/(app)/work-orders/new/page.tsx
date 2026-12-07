import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, devices, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { WorkOrderForm } from "../work-order-form";

export default async function NewWorkOrderPage() {
  await requirePermission("devices:write");

  const [deviceOptions, { t }] = await Promise.all([
    db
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
      .orderBy(asc(clients.name), asc(sites.name)),
    getI18n(),
  ]);

  if (deviceOptions.length === 0) redirect("/devices/new");

  return (
    <FormPageShell
      backHref="/work-orders"
      backLabel={t("nav.workOrders")}
      title={t("page.workOrders.new")}
    >
      <WorkOrderForm deviceOptions={deviceOptions} />
    </FormPageShell>
  );
}
