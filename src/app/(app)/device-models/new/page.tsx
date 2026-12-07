import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { DeviceModelForm } from "../model-form";

export default async function NewDeviceModelPage() {
  await requirePermission("devices:write");
  const { t } = await getI18n();

  return (
    <FormPageShell
      backHref="/device-models"
      backLabel={t("nav.deviceModels")}
      title={t("page.deviceModels.new")}
    >
      <DeviceModelForm />
    </FormPageShell>
  );
}
