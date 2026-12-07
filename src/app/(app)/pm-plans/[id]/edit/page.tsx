import { notFound } from "next/navigation";
import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { pmPlans, pmTemplates, deviceModels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { PmPlanForm } from "../../plan-form";

export default async function EditPmPlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[plan], models, templates, { t }] = await Promise.all([
    db.select().from(pmPlans).where(eq(pmPlans.id, id)).limit(1),
    db
      .select()
      .from(deviceModels)
      .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model)),
    db.select().from(pmTemplates).orderBy(asc(pmTemplates.name)),
    getI18n(),
  ]);

  if (!plan) notFound();

  return (
    <FormPageShell
      backHref="/pm-plans"
      backLabel={t("nav.pmPlans")}
      title={t("page.pmPlans.edit")}
    >
      <PmPlanForm
        plan={{
          id: plan.id,
          deviceModelId: plan.deviceModelId,
          templateId: plan.templateId,
          intervalDays: plan.intervalDays,
          active: plan.active,
        }}
        models={models.map((m) => ({
          id: m.id,
          manufacturer: m.manufacturer,
          model: m.model,
          category: m.category,
          gmdnCode: m.gmdnCode,
          defaultRiskClass: m.defaultRiskClass,
          recommendedPmIntervalDays: m.recommendedPmIntervalDays,
          calibrationIntervalDays: m.calibrationIntervalDays,
          electricalSafetyStandard: m.electricalSafetyStandard,
          expectedLifespanYears: m.expectedLifespanYears,
          notes: m.notes,
          label: `${m.manufacturer} ${m.model}`,
        }))}
        templates={templates.map((tpl) => ({
          id: tpl.id,
          label: `${tpl.name} (v${tpl.version})`,
          active: tpl.active,
        }))}
      />
    </FormPageShell>
  );
}
