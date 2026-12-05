import { requirePermission } from "@/lib/session";
import { PartForm } from "../part-form";

export default async function NewPartPage() {
  await requirePermission("devices:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Add part</h1>
      <p className="mt-1 text-sm text-gray-600">
        Catalog entries are shared across work orders and stock movements; the
        part number must be unique.
      </p>
      <div className="mt-4">
        <PartForm />
      </div>
    </div>
  );
}
