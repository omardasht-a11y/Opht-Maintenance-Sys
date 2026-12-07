import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { Building2, ChevronRight } from "lucide-react";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { billableData } from "@/lib/billing";
import { getSettings } from "@/lib/settings";
import { getI18n } from "@/lib/i18n/server";
import { FormPageShell } from "@/components/ui/form-page-shell";
import { InvoiceBuilder } from "../invoice-builder";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  await requirePermission("billing:write");
  const [{ clientId }, { locale, t }] = await Promise.all([
    searchParams,
    getI18n(),
  ]);
  const isAr = locale === "ar";

  if (!clientId) {
    const clientRows = await db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(asc(clients.name));

    return (
      <FormPageShell
        backHref="/invoices"
        backLabel={t("nav.invoices")}
        title={t("page.invoices.new")}
        subtitle={
          isAr
            ? "اختر العميل لإصدار الفاتورة؛ سيجمع منشئ الفواتير أوامر العمل المكتملة ورسوم العقود المستحقة."
            : "Choose the client to bill. The builder collects their resolved work orders and due contract fee periods."
        }
        maxWidth="max-w-2xl"
      >
        <div className="divide-y divide-slate-100">
          {clientRows.map((c) => (
            <Link
              key={c.id}
              href={`/invoices/new?clientId=${c.id}`}
              className="flex items-center justify-between gap-3 py-3 text-sm font-medium text-slate-900 transition hover:text-[#0F766E]"
            >
              <span className="flex items-center gap-2.5">
                <Building2 className="h-4 w-4 text-slate-400" />
                {c.name}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400 rtl:rotate-180" />
            </Link>
          ))}
          {clientRows.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-500">
              {isAr ? "لا يوجد عملاء بعد." : "No clients yet."}
            </p>
          )}
        </div>
      </FormPageShell>
    );
  }

  if (!isUuid(clientId)) notFound();

  const [[client], data, settingsRow] = await Promise.all([
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .where(eq(clients.id, clientId))
      .limit(1),
    billableData(clientId),
    getSettings(),
  ]);
  if (!client) notFound();

  return (
    <FormPageShell
      backHref="/invoices/new"
      backLabel={isAr ? "اختيار عميل آخر" : "Choose another client"}
      title={`${t("page.invoices.new")} — ${client.name}`}
      maxWidth="max-w-5xl"
    >
      <InvoiceBuilder
        clientId={client.id}
        clientName={client.name}
        taxRatePercent={Number(settingsRow.taxRatePercent ?? "0")}
        defaultLaborRateUsd={data.defaultLaborRateUsd}
        workOrders={data.workOrders}
        contractFees={data.contractFees}
      />
    </FormPageShell>
  );
}
