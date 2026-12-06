import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, invoiceLines, invoices, workOrders } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { can } from "@/lib/rbac";
import { InvoiceActions } from "./invoice-actions";

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  issued: "bg-blue-50 text-blue-700",
  paid: "bg-green-50 text-green-700",
  void: "bg-red-50 text-red-700",
};

const KIND_LABELS: Record<string, string> = {
  labor: "Labor",
  part: "Parts",
  contract_fee: "Contract fee",
  custom: "Custom",
};

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("billing:read");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [invoice] = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      subtotalUsd: invoices.subtotalUsd,
      taxRatePercent: invoices.taxRatePercent,
      taxUsd: invoices.taxUsd,
      totalUsd: invoices.totalUsd,
      notes: invoices.notes,
      issuedAt: invoices.issuedAt,
      paidAt: invoices.paidAt,
      voidedAt: invoices.voidedAt,
      clientName: clients.name,
    })
    .from(invoices)
    .innerJoin(clients, eq(invoices.clientId, clients.id))
    .where(eq(invoices.id, id))
    .limit(1);
  if (!invoice) notFound();

  const lines = await db
    .select({
      id: invoiceLines.id,
      kind: invoiceLines.kind,
      description: invoiceLines.description,
      quantity: invoiceLines.quantity,
      unitPriceUsd: invoiceLines.unitPriceUsd,
      amountUsd: invoiceLines.amountUsd,
      workOrderId: invoiceLines.workOrderId,
      workOrderNumber: workOrders.number,
      periodStart: invoiceLines.periodStart,
      periodEnd: invoiceLines.periodEnd,
    })
    .from(invoiceLines)
    .leftJoin(workOrders, eq(invoiceLines.workOrderId, workOrders.id))
    .where(eq(invoiceLines.invoiceId, id))
    .orderBy(asc(invoiceLines.position));

  return (
    <div>
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">
            {invoice.number ?? "Unnumbered draft"} — {invoice.clientName}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-gray-600">
            <span
              className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[invoice.status] ?? "bg-gray-100 text-gray-700"}`}
            >
              {invoice.status}
            </span>
            {invoice.issueDate && <span>Issued {invoice.issueDate}</span>}
            {invoice.dueDate && <span>· Due {invoice.dueDate}</span>}
            {invoice.paidAt && <span>· Paid</span>}
            {invoice.voidedAt && <span>· Voided</span>}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={`/invoices/${id}/pdf`}
            target="_blank"
            className="text-sm text-gray-900 underline hover:text-gray-600"
          >
            PDF
          </Link>
          {can(user.role, "billing:write") && (
            <InvoiceActions invoiceId={id} status={invoice.status} />
          )}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Kind</th>
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium">Qty</th>
              <th className="px-4 py-3 font-medium">Unit price</th>
              <th className="px-4 py-3 font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr
                key={line.id}
                className="border-b border-gray-100 last:border-0"
              >
                <td className="px-4 py-3 text-gray-600">
                  {KIND_LABELS[line.kind] ?? line.kind}
                </td>
                <td className="px-4 py-3 text-gray-900">
                  {line.description}
                  {line.workOrderNumber && (
                    <Link
                      href={`/work-orders/${line.workOrderId}`}
                      className="ml-2 text-xs text-gray-500 underline hover:text-gray-700"
                    >
                      {line.workOrderNumber}
                    </Link>
                  )}
                  {line.periodStart && line.periodEnd && (
                    <span className="ml-2 text-xs text-gray-500">
                      {line.periodStart} → {line.periodEnd}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">{line.quantity}</td>
                <td className="px-4 py-3 text-gray-600">
                  {line.unitPriceUsd} USD
                </td>
                <td className="px-4 py-3 text-gray-900">
                  {line.amountUsd} USD
                </td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                  No lines.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-gray-200">
              <td colSpan={4} className="px-4 py-2 text-right text-gray-600">
                Subtotal
              </td>
              <td className="px-4 py-2 text-gray-900">
                {invoice.subtotalUsd} USD
              </td>
            </tr>
            <tr>
              <td colSpan={4} className="px-4 py-2 text-right text-gray-600">
                VAT ({invoice.taxRatePercent}%)
              </td>
              <td className="px-4 py-2 text-gray-900">{invoice.taxUsd} USD</td>
            </tr>
            <tr className="border-t border-gray-200">
              <td
                colSpan={4}
                className="px-4 py-2 text-right font-semibold text-gray-900"
              >
                Total
              </td>
              <td className="px-4 py-2 font-semibold text-gray-900">
                {invoice.totalUsd} USD
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {invoice.notes && (
        <p className="mt-3 max-w-2xl whitespace-pre-line text-sm text-gray-600">
          {invoice.notes}
        </p>
      )}
    </div>
  );
}
