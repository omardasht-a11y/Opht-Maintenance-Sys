import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { invoiceLines, invoices } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";

export default async function PortalInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePortalUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, id), eq(invoices.clientId, user.clientId)))
    .limit(1);
  if (!invoice || !invoice.number) notFound();

  const lines = await db
    .select()
    .from(invoiceLines)
    .where(eq(invoiceLines.invoiceId, invoice.id))
    .orderBy(asc(invoiceLines.position));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/portal/invoices" className="text-sm text-gray-500 hover:text-gray-900">
          ← Invoices
        </Link>
        <h1 className="mt-2 text-lg font-semibold text-gray-900">
          Invoice {invoice.number}
        </h1>
      </div>

      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-gray-500">Status</dt>
          <dd className="text-gray-900">{invoice.status}</dd>
          <dt className="text-gray-500">Issue date</dt>
          <dd className="text-gray-900">{invoice.issueDate ?? "—"}</dd>
          <dt className="text-gray-500">Due date</dt>
          <dd className="text-gray-900">{invoice.dueDate ?? "—"}</dd>
          {invoice.paidAt && (
            <>
              <dt className="text-gray-500">Paid</dt>
              <dd className="text-gray-900">
                {invoice.paidAt.toISOString().slice(0, 10)}
              </dd>
            </>
          )}
        </dl>
      </section>

      <section className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium">Qty</th>
              <th className="px-4 py-3 font-medium">Unit price</th>
              <th className="px-4 py-3 font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 text-gray-900">{line.description}</td>
                <td className="px-4 py-3 text-gray-600">{line.quantity}</td>
                <td className="px-4 py-3 text-gray-600">{line.unitPriceUsd} USD</td>
                <td className="px-4 py-3 text-gray-600">{line.amountUsd} USD</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <div className="ml-auto max-w-xs space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-500">Subtotal</span>
            <span className="text-gray-900">{invoice.subtotalUsd} USD</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Tax ({invoice.taxRatePercent}%)</span>
            <span className="text-gray-900">{invoice.taxUsd} USD</span>
          </div>
          <div className="flex justify-between border-t border-gray-200 pt-1 font-medium">
            <span className="text-gray-900">Total</span>
            <span className="text-gray-900">{invoice.totalUsd} USD</span>
          </div>
        </div>
        {invoice.notes && (
          <p className="mt-4 whitespace-pre-wrap text-sm text-gray-600">
            {invoice.notes}
          </p>
        )}
      </section>
    </div>
  );
}
