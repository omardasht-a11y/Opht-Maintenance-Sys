import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, contracts } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { ContractForm } from "../../contract-form";

export default async function EditContractPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("billing:write");
  const { id } = await params;

  const [[contract], clientRows] = await Promise.all([
    db.select().from(contracts).where(eq(contracts.id, id)).limit(1),
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(asc(clients.name)),
  ]);
  if (!contract) notFound();

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">
        Edit contract {contract.number}
      </h1>
      <p className="mt-1 text-sm text-gray-600">
        Changes are audit-logged. Fee periods already billed keep the amounts
        they were issued with.
      </p>
      <div className="mt-4">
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
            notes: contract.notes,
          }}
          clients={clientRows}
        />
      </div>
    </div>
  );
}
