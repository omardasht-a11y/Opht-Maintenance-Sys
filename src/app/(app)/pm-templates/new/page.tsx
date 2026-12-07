import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { PmTemplateForm } from "../template-form";

export default async function NewPmTemplatePage() {
  await requirePermission("devices:write");
  const { t } = await getI18n();

  return (
    <FormPageShell
      backHref="/pm-templates"
      backLabel={t("nav.pmTemplates")}
      title={t("page.pmTemplates.new")}
      maxWidth="max-w-4xl"
    >
      <PmTemplateForm />
    </FormPageShell>
  );
}
