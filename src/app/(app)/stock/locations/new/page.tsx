import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { StockLocationForm } from "../location-form";

export default async function NewStockLocationPage() {
  await requirePermission("devices:write");
  const { t } = await getI18n();

  return (
    <FormPageShell
      backHref="/stock/locations"
      backLabel={t("nav.locations")}
      title={t("page.locations.new")}
    >
      <StockLocationForm />
    </FormPageShell>
  );
}
