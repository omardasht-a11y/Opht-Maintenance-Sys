import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { ArrowLeft, CreditCard, Download } from "lucide-react";
import { db } from "@/db";
import {
  clients,
  invoiceLines,
  invoicePayments,
  invoices,
  users,
  workOrders,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { can } from "@/lib/rbac";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { InvoiceActions } from "./invoice-actions";
import { InvoicePaymentPanel } from "./payment-panel";

const KIND_LABELS: Record<string, { en: string; ar: string }> = {
  labor: { en: "Labor", ar: "عمل هندسي" },
  part: { en: "Parts", ar: "قطع غيار" },
  contract_fee: { en: "Contract fee", ar: "رسوم عقد" },
  custom: { en: "Custom", ar: "بند مخصص" },
};

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("billing:read");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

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

  const [lines, payments] = await Promise.all([
    db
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
      .orderBy(asc(invoiceLines.position)),
    db
      .select({
        id: invoicePayments.id,
        amountUsd: invoicePayments.amountUsd,
        method: invoicePayments.method,
        reference: invoicePayments.reference,
        paidOn: invoicePayments.paidOn,
        note: invoicePayments.note,
        recordedByName: users.name,
      })
      .from(invoicePayments)
      .leftJoin(users, eq(invoicePayments.recordedBy, users.id))
      .where(eq(invoicePayments.invoiceId, id))
      .orderBy(desc(invoicePayments.paidOn), desc(invoicePayments.createdAt)),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/invoices"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.invoices")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={`${invoice.number ?? (isAr ? "مسودة غير مرقمة" : "Unnumbered draft")} — ${invoice.clientName}`}
            subtitle={[
              invoice.issueDate
                ? `${isAr ? "تاريخ الإصدار" : "Issued"} ${invoice.issueDate}`
                : null,
              invoice.dueDate
                ? `${isAr ? "تاريخ الاستحقاق" : "Due"} ${invoice.dueDate}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            badge={
              <StatusBadge
                label={t(`status.${invoice.status}`, invoice.status)}
                tone={statusTone(invoice.status)}
              />
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/invoices/${id}/pdf`}
                  target="_blank"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-[#0F766E]" />
                  {t("common.downloadPdf")}
                </Link>
                {can(user.role, "billing:write") && (
                  <InvoiceActions invoiceId={id} status={invoice.status} />
                )}
              </div>
            }
          />
        </div>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-medium uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 text-start">{t("common.type")}</th>
                <th className="px-4 py-3 text-start">
                  {isAr ? "الوصف" : "Description"}
                </th>
                <th className="px-4 py-3 text-end">
                  {isAr ? "الكمية" : "Qty"}
                </th>
                <th className="px-4 py-3 text-end">
                  {isAr ? "سعر الوحدة" : "Unit price"}
                </th>
                <th className="px-4 py-3 text-end">
                  {isAr ? "المبلغ" : "Amount"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((line) => (
                <tr key={line.id} className="transition hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-slate-600">
                    {KIND_LABELS[line.kind]?.[locale] ?? line.kind}
                  </td>
                  <td className="px-4 py-3 text-slate-900">
                    {line.description}
                    {line.workOrderNumber && (
                      <Link
                        href={`/work-orders/${line.workOrderId}`}
                        className="ms-2 font-mono text-xs text-[#0F766E] hover:underline"
                      >
                        {line.workOrderNumber}
                      </Link>
                    )}
                    {line.periodStart && line.periodEnd && (
                      <span className="ms-2 font-mono text-xs text-slate-500">
                        {line.periodStart} → {line.periodEnd}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-end font-mono text-xs text-slate-600">
                    {line.quantity}
                  </td>
                  <td className="px-4 py-3 text-end font-mono text-xs text-slate-600">
                    {line.unitPriceUsd} USD
                  </td>
                  <td className="px-4 py-3 text-end font-mono text-xs font-medium text-slate-900">
                    {line.amountUsd} USD
                  </td>
                </tr>
              ))}
              {lines.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    {isAr ? "لا توجد بنود في الفاتورة." : "No invoice lines."}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot className="bg-slate-50/60">
              <tr className="border-t border-slate-200">
                <td
                  colSpan={4}
                  className="px-4 py-2.5 text-end text-xs font-medium text-slate-600"
                >
                  {isAr ? "المجموع الفرعي" : "Subtotal"}
                </td>
                <td className="px-4 py-2.5 text-end font-mono text-xs font-medium text-slate-900">
                  {invoice.subtotalUsd} USD
                </td>
              </tr>
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-2 text-end text-xs font-medium text-slate-600"
                >
                  {isAr ? "ضريبة القيمة المضافة" : "VAT"} (
                  {invoice.taxRatePercent}%)
                </td>
                <td className="px-4 py-2 text-end font-mono text-xs font-medium text-slate-900">
                  {invoice.taxUsd} USD
                </td>
              </tr>
              <tr className="border-t border-slate-200">
                <td
                  colSpan={4}
                  className="px-4 py-3 text-end text-sm font-semibold text-slate-900"
                >
                  {t("common.total")}
                </td>
                <td className="px-4 py-3 text-end font-mono text-sm font-semibold text-[#0B2545]">
                  {invoice.totalUsd} USD
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {invoice.notes && (
        <Card className="p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t("common.notes")}
          </h2>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
            {invoice.notes}
          </p>
        </Card>
      )}

      {/* Phase 3: Partial / Full Payments & Reference Ledger */}
      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[#0F766E]" />
          <h2 className="text-sm font-semibold text-slate-900">
            {isAr ? "الدفعات الجزئية وسجل التحصيل" : "Payments & installments"}
          </h2>
        </div>
        <InvoicePaymentPanel
          invoiceId={id}
          invoiceStatus={invoice.status}
          totalUsd={Number(invoice.totalUsd)}
          payments={payments}
          canWrite={can(user.role, "billing:write")}
        />
      </Card>
    </div>
  );
}
