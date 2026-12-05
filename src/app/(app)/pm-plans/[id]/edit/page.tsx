import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { pmPlans, pmTemplates, deviceModels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { PmPlanForm } from "../../plan-form";

export default async function EditPmPlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [plan] = await db
    .select()
    .from(pmPlans)
    .where(eq(pmPlans.id, id))
    .limit(1);

  if (!plan) {
    return <p className="text-sm text-gray-600">Plan not found.</p>;
  }

  const [models, templates] = await Promise.all([
    db
      .select()
      .from(deviceModels)
      .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model)),
    db.select().from(pmTemplates).orderBy(asc(pmTemplates.name)),
  ]);

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Edit PM plan</h1>
      <div className="mt-4">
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
            label: `${m.manufacturer} ${m.model}`,
          }))}
          templates={templates.map((t) => ({
            id: t.id,
            label: `${t.name} (v${t.version})`,
            active: t.active,
          }))}
        />
      </div>
    </div>
  );
}
