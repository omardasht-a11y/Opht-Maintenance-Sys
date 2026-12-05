import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { parts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { PartForm } from "../../part-form";

export default async function EditPartPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [part] = await db
    .select()
    .from(parts)
    .where(eq(parts.id, id))
    .limit(1);
  if (!part) notFound();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Edit part</h1>
      <p className="mt-1 text-sm text-gray-600">
        Changes are audit-logged. Minimum stock drives the low-stock flags and
        the daily digest.
      </p>
      <div className="mt-4">
        <PartForm
          part={{
            id: part.id,
            name: part.name,
            partNumber: part.partNumber,
            manufacturer: part.manufacturer,
            unitCostUsd: part.unitCostUsd,
            minStock: part.minStock,
            notes: part.notes,
          }}
        />
      </div>
    </div>
  );
}
