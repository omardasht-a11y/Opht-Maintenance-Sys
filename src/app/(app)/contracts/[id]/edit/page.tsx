import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, contracts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { ContractForm } from "../../contract-form";

export default async function EditContractPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("billing:write");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [[contract], clientRows, { locale, t }] = await Promise.all([
    db.select().from(contracts).where(eq(contracts.id, id)).limit(1),
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(asc(clients.name)),
    getI18n(),
  ]);
  if (!contract) notFound();
  const isAr = locale === "ar";

  return (
    <FormPageShell
      backHref={`/contracts/${id}`}
      backLabel={contract.number}
      title={`${t("page.contracts.edit")}: ${contract.number}`}
      subtitle={
        isAr
          ? "الفترات التي تمت فوترتها مسبقاً تحتفظ بقيمها الأصلية."
          : "Changes are audit-logged. Fee periods already billed keep the amounts they were issued with."
      }
    >
      <ContractForm
        contract={{
          id: contract.id,
          clientId: contract.clientId,
          title: contract.title,
          startDate: contract.startDate,
          endDate: contract.endDate,
          billingIntervalMonths: contract.billingIntervalMonths,
          defaultPeriodicFeeUsd: contract.defaultPeriodicFeeUsd,
          laborRateUsd: contract.laborRateUsd,
          coverageTier: contract.coverageTier,
          slaResponseHours: contract.slaResponseHours,
          slaResolutionHours: contract.slaResolutionHours,
          notes: contract.notes,
        }}
        clients={clientRows}
      />
    </FormPageShell>
  );
}
