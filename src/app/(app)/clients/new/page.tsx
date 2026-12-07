import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { ClientForm } from "../client-form";

export default async function NewClientPage() {
  await requirePermission("clients:write");
  const { t } = await getI18n();

  return (
    <FormPageShell
      backHref="/clients"
      backLabel={t("nav.clients")}
      title={t("page.clients.new")}
    >
      <ClientForm />
    </FormPageShell>
  );
}
