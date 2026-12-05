import { requirePermission } from "@/lib/session";
import { LaborRateForm } from "../labor-rate-form";

export default async function NewLaborRatePage() {
  await requirePermission("billing:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Add labor rate</h1>
      <p className="mt-1 text-sm text-gray-600">
        Rates are named roles (senior engineer, field technician, …) with an
        hourly USD price used on invoice labor lines.
      </p>
      <div className="mt-4">
        <LaborRateForm />
      </div>
    </div>
  );
}
