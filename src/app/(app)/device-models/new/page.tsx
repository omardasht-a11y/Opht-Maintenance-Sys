import { requirePermission } from "@/lib/session";
import { DeviceModelForm } from "../model-form";

export default async function NewDeviceModelPage() {
  await requirePermission("devices:write");

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">New device model</h1>
      <div className="mt-4">
        <DeviceModelForm />
      </div>
    </div>
  );
}
