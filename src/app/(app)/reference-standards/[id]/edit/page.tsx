import { eq } from "drizzle-orm";
import { db } from "@/db";
import { referenceStandards } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { ReferenceStandardForm } from "../../standard-form";

export default async function EditReferenceStandardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("devices:write");
  const { id } = await params;

  const [standard] = await db
    .select()
    .from(referenceStandards)
    .where(eq(referenceStandards.id, id))
    .limit(1);

  if (!standard) {
    return <p className="text-sm text-gray-600">Reference standard not found.</p>;
  }

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        Edit reference standard: {standard.name}
      </h1>
      <div className="mt-4">
        <ReferenceStandardForm
          standard={{
            id: standard.id,
            name: standard.name,
            serialNumber: standard.serialNumber,
            certificateNumber: standard.certificateNumber,
            certificateExpiry: standard.certificateExpiry,
            notes: standard.notes,
          }}
        />
      </div>
    </div>
  );
}
