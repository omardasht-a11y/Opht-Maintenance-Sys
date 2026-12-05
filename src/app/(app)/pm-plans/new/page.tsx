import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { deviceModels, pmTemplates } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { PmPlanForm } from "../plan-form";

export default async function NewPmPlanPage() {
  await requirePermission("devices:write");

  const [models, templates] = await Promise.all([
    db
      .select()
      .from(deviceModels)
      .orderBy(asc(deviceModels.manufacturer), asc(deviceModels.model)),
    db.select().from(pmTemplates).orderBy(asc(pmTemplates.name)),
  ]);

  if (models.length === 0) redirect("/device-models/new");
  if (templates.length === 0) redirect("/pm-templates/new");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">New PM plan</h1>
      <div className="mt-4">
        <PmPlanForm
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
