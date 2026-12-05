import { requirePermission } from "@/lib/session";
import { ClientForm } from "../client-form";

export default async function NewClientPage() {
  await requirePermission("clients:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">New client</h1>
      <div className="mt-4">
        <ClientForm />
      </div>
    </div>
  );
}
