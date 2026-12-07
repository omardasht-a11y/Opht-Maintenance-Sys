import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, Download } from "lucide-react";
import { db } from "@/db";
import { invoiceLines, invoices } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

export default async function PortalInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePortalUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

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
        <Link
          href="/portal/invoices"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.portal.invoices")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={`${isAr ? "فاتورة" : "Invoice"} ${invoice.number}`}
            badge={
              <StatusBadge
                label={t(`status.${invoice.status}`, invoice.status)}
                tone={statusTone(invoice.status)}
              />
            }
            actions={
              <Link
                href={`/invoices/${invoice.id}/pdf`}
                target="_blank"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-[#0F766E]" />
                {t("common.downloadPdf")}
              </Link>
            }
          />
        </div>
      </div>

      <Card className="p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "تاريخ الإصدار" : "Issue date"}
            </dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-900">
              {invoice.issueDate ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">
              {isAr ? "تاريخ الاستحقاق" : "Due date"}
            </dt>
            <dd className="mt-0.5 font-mono text-xs text-slate-900">
              {invoice.dueDate ?? "—"}
            </dd>
          </div>
          {invoice.paidAt && (
            <div>
              <dt className="text-xs text-slate-500">
                {isAr ? "تاريخ السداد" : "Paid"}
              </dt>
              <dd className="mt-0.5 font-mono text-xs text-emerald-700">
                {invoice.paidAt.toISOString().slice(0, 10)}
              </dd>
            </div>
          )}
        </dl>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-medium uppercase tracking-wider text-slate-500">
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
                  <td className="px-4 py-3 text-slate-900">
                    {line.description}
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
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5">
        <div className="ms-auto max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">
              {isAr ? "المجموع الفرعي" : "Subtotal"}
            </span>
            <span className="font-mono text-xs text-slate-900">
              {invoice.subtotalUsd} USD
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">
              {isAr ? "الضريبة" : "Tax"} ({invoice.taxRatePercent}%)
            </span>
            <span className="font-mono text-xs text-slate-900">
              {invoice.taxUsd} USD
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold">
            <span className="text-slate-900">{t("common.total")}</span>
            <span className="font-mono text-sm text-[#0B2545]">
              {invoice.totalUsd} USD
            </span>
          </div>
        </div>
        {invoice.notes && (
          <p className="mt-4 border-t border-slate-100 pt-3 whitespace-pre-wrap text-sm text-slate-600">
            {invoice.notes}
          </p>
        )}
      </Card>
    </div>
  );
}
