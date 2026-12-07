import { asc } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { ContractForm } from "../contract-form";

export default async function NewContractPage() {
  await requirePermission("billing:write");

  const [clientRows, { locale, t }] = await Promise.all([
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(asc(clients.name)),
    getI18n(),
  ]);
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref="/contracts"
      backLabel={t("nav.contracts")}
      title={t("page.contracts.new")}
      subtitle={
        isAr
          ? "تبدأ العقود كمسودات؛ أضف الأجهزة المشمولة من صفحة العقد ثم قم بتفعيله."
          : "Contracts start as drafts. Add covered devices on the contract page, then activate it."
      }
    >
      <ContractForm clients={clientRows} />
    </FormPageShell>
  );
}
