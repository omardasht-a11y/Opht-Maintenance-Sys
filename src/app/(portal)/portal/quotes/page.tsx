import { desc, eq } from "drizzle-orm";
import { FileSpreadsheet } from "lucide-react";
import { db } from "@/db";
import { deviceModels, devices, repairQuotes } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { QuoteDecisionControls } from "./quote-decision";

const STATUS_META: Record<
  string,
  { en: string; ar: string; tone: "info" | "success" | "danger" | "neutral" }
> = {
  sent: { en: "Awaiting your decision", ar: "بانتظار موافقتك", tone: "info" },
  approved: { en: "Approved", ar: "معتمد", tone: "success" },
  rejected: { en: "Rejected", ar: "مرفوض", tone: "danger" },
  expired: { en: "Expired", ar: "منتهي الصلاحية", tone: "neutral" },
};

export default async function PortalQuotesPage() {
  const [user, { locale }] = await Promise.all([
    requirePortalUser(),
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const cur = isAr ? "دولار" : "USD";

  const rows = await db
    .select({
      id: repairQuotes.id,
      number: repairQuotes.number,
      title: repairQuotes.title,
      items: repairQuotes.items,
      subtotalUsd: repairQuotes.subtotalUsd,
      taxRatePercent: repairQuotes.taxRatePercent,
      taxUsd: repairQuotes.taxUsd,
      totalUsd: repairQuotes.totalUsd,
      status: repairQuotes.status,
      validUntil: repairQuotes.validUntil,
      notes: repairQuotes.notes,
      clientDecisionNote: repairQuotes.clientDecisionNote,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
    })
    .from(repairQuotes)
    .innerJoin(devices, eq(repairQuotes.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .where(eq(repairQuotes.clientId, user.clientId))
    .orderBy(desc(repairQuotes.createdAt));

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? "عروض أسعار الإصلاح" : "Repair quotes"}
        subtitle={
          isAr
            ? "راجع عروض أسعار الصيانة وقطع الغيار ووافق عليها أو ارفضها مباشرة."
            : "Review repair and spare parts estimates and approve or reject them online."
        }
      />

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title={isAr ? "لا توجد عروض أسعار حالياً" : "No repair quotes yet"}
            description={
              isAr
                ? "ستظهر هنا عروض الأسعار المرسلة من فريق الصيانة للموافقة عليها."
                : "Repair estimates sent by our engineering team will appear here."
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {rows.map((q) => {
            const st = STATUS_META[q.status] ?? STATUS_META.sent;
            return (
              <Card key={q.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F766E]">
                        {q.number}
                      </span>
                      <StatusBadge label={isAr ? st.ar : st.en} tone={st.tone} />
                    </div>
                    <h2 className="mt-1 text-base font-semibold text-slate-900">
                      {q.title}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {q.manufacturer} {q.model} · S/N {q.serialNumber}
                      {q.validUntil
                        ? ` · ${isAr ? "صالح حتى" : "Valid until"} ${q.validUntil}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-xs text-slate-500">
                      {isAr ? "الإجمالي" : "Total"}
                    </p>
                    <p className="font-mono text-lg font-bold text-[#0F766E]">
                      {Number(q.totalUsd).toFixed(2)} {cur}
                    </p>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-[#0B1526]">
                        <th className="px-3 py-2 text-start">
                          {isAr ? "البند" : "Description"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr ? "الكمية" : "Qty"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr ? "السعر" : "Unit"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr ? "المبلغ" : "Amount"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {q.items.map((item, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                            {item.description}
                          </td>
                          <td className="px-3 py-2 text-end font-mono text-slate-600">
                            {item.qty}
                          </td>
                          <td className="px-3 py-2 text-end font-mono text-slate-600">
                            {Number(item.unitPriceUsd).toFixed(2)} {cur}
                          </td>
                          <td className="px-3 py-2 text-end font-mono font-medium text-slate-900">
                            {(item.qty * item.unitPriceUsd).toFixed(2)} {cur}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {q.notes && (
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                    {q.notes}
                  </p>
                )}

                {q.clientDecisionNote && q.status !== "sent" && (
                  <p className="mt-2 text-xs text-slate-500">
                    {isAr ? "ملاحظتك: " : "Your note: "}
                    {q.clientDecisionNote}
                  </p>
                )}

                {q.status === "sent" && <QuoteDecisionControls quoteId={q.id} />}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
