import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { ReferenceStandardForm } from "../standard-form";

export default async function NewReferenceStandardPage() {
  await requirePermission("devices:write");
  const { t } = await getI18n();

  return (
    <FormPageShell
      backHref="/reference-standards"
      backLabel={t("nav.referenceStandards")}
      title={t("page.referenceStandards.new")}
    >
      <ReferenceStandardForm />
    </FormPageShell>
  );
}
