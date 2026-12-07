import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { LaborRateForm } from "../labor-rate-form";

export default async function NewLaborRatePage() {
  await requirePermission("billing:write");
  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/labor-rates"
      backLabel={t("nav.laborRates")}
      title={t("page.laborRates.new")}
      subtitle={
        isAr
          ? "أسعار ساعات العمل حسب الدور الهندسي (مهندس أول، مهندس ميداني…) المستخدمة في بنود الفواتير."
          : "Named engineering roles with an hourly USD price used on invoice labor lines."
      }
    >
      <LaborRateForm />
    </FormPageShell>
  );
}
