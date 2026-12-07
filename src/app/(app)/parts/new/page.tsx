import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { PartForm } from "../part-form";

export default async function NewPartPage() {
  await requirePermission("devices:write");
  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/parts"
      backLabel={t("nav.parts")}
      title={t("page.parts.new")}
      subtitle={
        isAr
          ? "عناصر الكتالوج مشتركة بين أوامر العمل وحركات المخزون؛ يجب أن يكون رقم القطعة فريداً."
          : "Catalog entries are shared across work orders and stock movements; the part number must be unique."
      }
    >
      <PartForm />
    </FormPageShell>
  );
}
