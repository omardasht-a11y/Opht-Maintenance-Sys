import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { parts, stockLocations } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { MovementForm } from "../movement-form";

export default async function NewMovementPage() {
  await requirePermission("devices:write");

  const [partRows, locationRows, { locale, t }] = await Promise.all([
    db
      .select({ id: parts.id, name: parts.name, partNumber: parts.partNumber })
      .from(parts)
      .orderBy(asc(parts.name)),
    db
      .select({
        id: stockLocations.id,
        name: stockLocations.name,
        type: stockLocations.type,
      })
      .from(stockLocations)
      .where(eq(stockLocations.active, true))
      .orderBy(asc(stockLocations.name)),
    getI18n(),
  ]);

  if (partRows.length === 0) redirect("/parts/new");
  if (locationRows.length === 0) redirect("/stock/locations/new");
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/stock"
      backLabel={t("nav.stock")}
      title={t("page.stock.new")}
      subtitle={
        isAr
          ? "الوارد يضيف للمخزون، الصرف يخصم منه، والتسوية تعدل الرصيد بقيمة موجبة أو سالبة."
          : "Receipts add stock, consumptions remove it, and adjustments correct the level with a signed delta."
      }
    >
      <MovementForm parts={partRows} locations={locationRows} />
    </FormPageShell>
  );
}
