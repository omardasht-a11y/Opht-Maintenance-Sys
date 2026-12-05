import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { InvoiceBuilder } from "../invoice-builder";
import { billableData } from "@/lib/billing";
import { getSettings } from "@/lib/settings";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  await requirePermission("billing:write");
  const { clientId } = await searchParams;

  if (!clientId) {
    const clientRows = await db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(asc(clients.name));

    return (
      <div>
        <h1 className="text-lg font-semibold text-gray-900">New invoice</h1>
        <p className="mt-1 text-sm text-gray-600">
          Choose the client to bill. The builder collects their resolved work
          orders and due contract fee periods.
        </p>
        <div className="mt-4 max-w-xl divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
          {clientRows.map((c) => (
            <Link
              key={c.id}
              href={`/invoices/new?clientId=${c.id}`}
              className="block px-4 py-3 text-sm font-medium text-gray-900 hover:bg-gray-50"
            >
              {c.name}
            </Link>
          ))}
          {clientRows.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-gray-500">
              No clients yet.
            </p>
          )}
        </div>
      </div>
    );
  }

  const [[client], data, settingsRow] = await Promise.all([
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .where(eq(clients.id, clientId))
      .limit(1),
    billableData(clientId),
    getSettings(),
  ]);
  if (!client) {
    return (
      <div>
        <h1 className="text-lg font-semibold text-gray-900">New invoice</h1>
        <p className="mt-1 text-sm text-red-600">Client not found.</p>
      </div>
    );
  }

  return (
    <InvoiceBuilder
      clientId={client.id}
      clientName={client.name}
      taxRatePercent={Number(settingsRow.taxRatePercent ?? "0")}
      defaultLaborRateUsd={data.defaultLaborRateUsd}
      workOrders={data.workOrders}
      contractFees={data.contractFees}
    />
  );
}
