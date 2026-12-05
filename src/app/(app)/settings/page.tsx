import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
  await requirePermission("users:manage");
  const settings = await getSettings();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Settings</h1>
      <p className="mt-1 text-sm text-gray-600">
        Company details appear on service reports and invoices.
      </p>
      <div className="mt-4">
        <SettingsForm settings={settings} />
      </div>
    </div>
  );
}
