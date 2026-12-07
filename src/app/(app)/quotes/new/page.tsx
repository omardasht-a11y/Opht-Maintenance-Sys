import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, deviceModels, devices, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { QuoteForm } from "../quote-form";

export default async function NewQuotePage() {
  await requirePermission("billing:write");
  const [deviceRows, settings, { locale }] = await Promise.all([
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
    getSettings(),
    getI18n(),
  ]);
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/quotes"
      backLabel={isAr ? "عروض الأسعار" : "Repair quotes"}
      title={isAr ? "عرض سعر إصلاح جديد" : "New repair quote"}
      subtitle={
        isAr
          ? "سيظهر عرض السعر فوراً في بوابة العميل للموافقة أو الرفض الإلكتروني."
          : "The estimate appears immediately in the client's portal for online approval or rejection."
      }
      maxWidth="max-w-3xl"
    >
      <QuoteForm
        taxRatePercent={Number(settings.taxRatePercent ?? "0")}
        devices={deviceRows.map((d) => ({
          id: d.id,
          label: `${d.clientName} — ${d.manufacturer} ${d.model} (S/N ${d.serialNumber}) · ${d.siteName}`,
        }))}
      />
    </FormPageShell>
  );
}
