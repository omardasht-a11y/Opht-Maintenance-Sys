import { notFound } from "next/navigation";
import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { pmTemplates, pmTemplateItems } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { PmTemplateForm } from "../../template-form";

export default async function EditPmTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[template], items, { t }] = await Promise.all([
    db.select().from(pmTemplates).where(eq(pmTemplates.id, id)).limit(1),
    db
      .select()
      .from(pmTemplateItems)
      .where(eq(pmTemplateItems.templateId, id))
      .orderBy(asc(pmTemplateItems.position)),
    getI18n(),
  ]);

  if (!template) notFound();

  return (
    <FormPageShell
      backHref="/pm-templates"
      backLabel={t("nav.pmTemplates")}
      title={`${t("page.pmTemplates.edit")}: ${template.name}`}
      maxWidth="max-w-4xl"
    >
      <PmTemplateForm
        template={{
          id: template.id,
          name: template.name,
          deviceCategory: template.deviceCategory,
          description: template.description,
          version: template.version,
        }}
        initialItems={items.map((item) => ({
          itemText: item.itemText,
          required: item.required,
        }))}
      />
    </FormPageShell>
  );
}
