import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { parts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { PartForm } from "../../part-form";

export default async function EditPartPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[part], { locale, t }] = await Promise.all([
    db.select().from(parts).where(eq(parts.id, id)).limit(1),
    getI18n(),
  ]);
  if (!part) notFound();
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/parts"
      backLabel={t("nav.parts")}
      title={`${t("page.parts.edit")}: ${part.name}`}
      subtitle={
        isAr
          ? "جميع التعديلات مسجلة في سجل التدقيق؛ الحد الأدنى للمخزون يحدد تنبيهات النقص."
          : "Changes are audit-logged. Minimum stock drives the low-stock flags and the daily digest."
      }
    >
      <PartForm
        part={{
          id: part.id,
          name: part.name,
          partNumber: part.partNumber,
          manufacturer: part.manufacturer,
          unitCostUsd: part.unitCostUsd,
          minStock: part.minStock,
          notes: part.notes,
        }}
      />
    </FormPageShell>
  );
}
