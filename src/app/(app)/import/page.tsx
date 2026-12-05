import { requirePermission } from "@/lib/session";
import { ImportForm } from "./import-form";

export default async function ImportPage() {
  await requirePermission("clients:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">CSV import</h1>
      <p className="mt-1 text-sm text-gray-600">
        Import master data from a spreadsheet. Every imported row is written to
        the audit trail.
      </p>
      <div className="mt-4">
        <ImportForm />
      </div>
    </div>
  );
}
