import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { laborRates } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { LaborRateForm } from "../../labor-rate-form";

export default async function EditLaborRatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("billing:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[rate], { locale, t }] = await Promise.all([
    db.select().from(laborRates).where(eq(laborRates.id, id)).limit(1),
    getI18n(),
  ]);
  if (!rate) notFound();
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/labor-rates"
      backLabel={t("nav.laborRates")}
      title={`${t("page.laborRates.edit")}: ${rate.name}`}
      subtitle={
        isAr
          ? "تحتفظ الفواتير الصادرة بالسعر الذي أُصدرت به ولا تتأثر بالتعديلات اللاحقة."
          : "Changes are audit-logged. Invoices snapshot the rate they were issued with."
      }
    >
      <LaborRateForm
        rate={{
          id: rate.id,
          name: rate.name,
          hourlyRateUsd: rate.hourlyRateUsd,
          isDefault: rate.isDefault,
          active: rate.active,
          notes: rate.notes,
        }}
      />
    </FormPageShell>
  );
}
