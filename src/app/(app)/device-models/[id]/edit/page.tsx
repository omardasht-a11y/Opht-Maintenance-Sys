import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceModelParts, deviceModels, parts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { DeviceModelForm } from "../../model-form";
import { ModelBomPanel } from "./model-bom-panel";

export default async function EditDeviceModelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[model], linkedParts, allParts, { t }] = await Promise.all([
    db.select().from(deviceModels).where(eq(deviceModels.id, id)).limit(1),
    db
      .select({
        bomId: deviceModelParts.id,
        partId: parts.id,
        name: parts.name,
        partNumber: parts.partNumber,
        note: deviceModelParts.note,
      })
      .from(deviceModelParts)
      .innerJoin(parts, eq(deviceModelParts.partId, parts.id))
      .where(eq(deviceModelParts.modelId, id))
      .orderBy(asc(parts.name)),
    db
      .select({ id: parts.id, name: parts.name, partNumber: parts.partNumber })
      .from(parts)
      .orderBy(asc(parts.name)),
    getI18n(),
  ]);
  if (!model) notFound();

  return (
    <FormPageShell
      backHref="/device-models"
      backLabel={t("nav.deviceModels")}
      title={`${t("page.deviceModels.edit")}: ${model.manufacturer} ${model.model}`}
      maxWidth="max-w-3xl"
    >
      <DeviceModelForm model={model} />
      <ModelBomPanel
        modelId={model.id}
        linkedParts={linkedParts}
        allParts={allParts}
      />
    </FormPageShell>
  );
}
