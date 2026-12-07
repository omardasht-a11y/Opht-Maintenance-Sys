import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { deviceModels, pmTemplates } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { PmPlanForm } from "../plan-form";

export default async function NewPmPlanPage() {
  await requirePermission("devices:write");

  const [models, templates, { t }] = await Promise.all([
    db
      .select()
      .from(deviceModels)
      .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model)),
    db.select().from(pmTemplates).orderBy(asc(pmTemplates.name)),
    getI18n(),
  ]);

  if (models.length === 0) redirect("/device-models/new");
  if (templates.length === 0) redirect("/pm-templates/new");

  return (
    <FormPageShell
      backHref="/pm-plans"
      backLabel={t("nav.pmPlans")}
      title={t("page.pmPlans.new")}
    >
      <PmPlanForm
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
