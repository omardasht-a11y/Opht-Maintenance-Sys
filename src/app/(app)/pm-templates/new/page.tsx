import { requirePermission } from "@/lib/session";
import { PmTemplateForm } from "../template-form";

export default async function NewPmTemplatePage() {
  await requirePermission("devices:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">New PM template</h1>
      <div className="mt-4">
        <PmTemplateForm />
      </div>
    </div>
  );
}
