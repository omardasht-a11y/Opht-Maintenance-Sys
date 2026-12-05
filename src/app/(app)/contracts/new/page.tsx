import { asc } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { ContractForm } from "../contract-form";

export default async function NewContractPage() {
  await requirePermission("billing:write");

  const clientRows = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(asc(clients.name));

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">New contract</h1>
      <p className="mt-1 text-sm text-gray-600">
        Contracts start as drafts. Add covered devices on the contract page,
        then activate it; fee periods are only generated for active contracts.
      </p>
      <div className="mt-4">
        <ContractForm clients={clientRows} />
      </div>
    </div>
  );
}
