import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { pmTemplates, pmTemplateItems } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { PmTemplateForm } from "../../template-form";

export default async function EditPmTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [template] = await db
    .select()
    .from(pmTemplates)
    .where(eq(pmTemplates.id, id))
    .limit(1);

  if (!template) {
    return <p className="text-sm text-gray-600">Template not found.</p>;
  }

  const items = await db
    .select()
    .from(pmTemplateItems)
    .where(eq(pmTemplateItems.templateId, id))
    .orderBy(asc(pmTemplateItems.position));

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        Edit PM template: {template.name}
      </h1>
      <div className="mt-4">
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
      </div>
    </div>
  );
}
