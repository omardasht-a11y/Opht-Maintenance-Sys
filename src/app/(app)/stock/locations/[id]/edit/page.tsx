import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { stockLocations } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { StockLocationForm } from "../../location-form";

export default async function EditStockLocationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[location], { locale, t }] = await Promise.all([
    db.select().from(stockLocations).where(eq(stockLocations.id, id)).limit(1),
    getI18n(),
  ]);
  if (!location) notFound();
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/stock/locations"
      backLabel={t("nav.locations")}
      title={`${t("page.locations.edit")}: ${location.name}`}
      subtitle={
        isAr
          ? "لا يتم حذف مواقع التخزين حفاظاً على سجل التدقيق؛ يمكنك تعطيل الموقع بدلاً من ذلك."
          : "Changes are audit-logged. Locations are never deleted; deactivate one instead."
      }
    >
      <StockLocationForm
        location={{
          id: location.id,
          name: location.name,
          type: location.type,
          active: location.active,
        }}
      />
    </FormPageShell>
  );
}
