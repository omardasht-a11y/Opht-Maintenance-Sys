import { requirePermission } from "@/lib/session";
import { ReferenceStandardForm } from "../standard-form";

export default async function NewReferenceStandardPage() {
  await requirePermission("devices:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        New reference standard
      </h1>
      <div className="mt-4">
        <ReferenceStandardForm />
      </div>
    </div>
  );
}
