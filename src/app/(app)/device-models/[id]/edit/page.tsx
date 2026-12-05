import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceModels } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { DeviceModelForm } from "../../model-form";

export default async function EditDeviceModelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [model] = await db
    .select()
    .from(deviceModels)
    .where(eq(deviceModels.id, id))
    .limit(1);

  if (!model) notFound();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        Edit model: {model.manufacturer} {model.model}
      </h1>
      <div className="mt-4">
        <DeviceModelForm model={model} />
      </div>
    </div>
  );
}
