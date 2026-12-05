import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { laborRates } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { LaborRateForm } from "../../labor-rate-form";

export default async function EditLaborRatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("billing:write");
  const { id } = await params;

  const [rate] = await db
    .select()
    .from(laborRates)
    .where(eq(laborRates.id, id))
    .limit(1);
  if (!rate) notFound();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Edit labor rate</h1>
      <p className="mt-1 text-sm text-gray-600">
        Changes are audit-logged. Invoices snapshot the rate they were issued
        with, so edits never rewrite issued invoices.
      </p>
      <div className="mt-4">
        <LaborRateForm
          rate={{
            id: rate.id,
            name: rate.name,
            hourlyRateUsd: rate.hourlyRateUsd,
            isDefault: rate.isDefault,
            active: rate.active,
            notes: rate.notes,
          }}
        />
      </div>
    </div>
  );
}
