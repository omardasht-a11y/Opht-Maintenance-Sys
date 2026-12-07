import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { FileSpreadsheet, Plus } from "lucide-react";
import { db } from "@/db";
import {
  clients,
  deviceModels,
  devices,
  repairQuotes,
} from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { buttonClass } from "@/lib/form-state";

const QUOTE_STATUS_LABELS: Record<
  string,
  { en: string; ar: string; tone: "info" | "success" | "danger" | "neutral" }
> = {
  sent: { en: "Awaiting approval", ar: "بانتظار موافقة العميل", tone: "info" },
  approved: { en: "Approved", ar: "معتمد", tone: "success" },
  rejected: { en: "Rejected", ar: "مرفوض", tone: "danger" },
  expired: { en: "Expired", ar: "منتهي الصلاحية", tone: "neutral" },
};

export default async function QuotesPage() {
  const [user, { locale }] = await Promise.all([
    requirePermission("billing:read"),
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const cur = isAr ? "دولار" : "USD";

  const rows = await db
    .select({
      id: repairQuotes.id,
      number: repairQuotes.number,
      title: repairQuotes.title,
      status: repairQuotes.status,
      totalUsd: repairQuotes.totalUsd,
      validUntil: repairQuotes.validUntil,
      clientDecisionNote: repairQuotes.clientDecisionNote,
      createdAt: repairQuotes.createdAt,
      clientName: clients.name,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
    })
    .from(repairQuotes)
    .innerJoin(clients, eq(repairQuotes.clientId, clients.id))
    .innerJoin(devices, eq(repairQuotes.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .orderBy(desc(repairQuotes.createdAt))
    .limit(100);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? "عروض أسعار الإصلاح" : "Repair quotes & estimates"}
        subtitle={
          isAr
            ? "أرسل عروض أسعار الإصلاح للعملاء للموافقة الإلكترونية من بوابة العملاء قبل استبدال القطع."
            : "Send itemized repair estimates for online client approval in the portal before replacing parts."
        }
        actions={
          can(user.role, "billing:write") ? (
            <Link href="/quotes/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {isAr ? "عرض سعر جديد" : "New quote"}
            </Link>
          ) : undefined
        }
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{isAr ? "الرقم" : "Quote #"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "العميل والجهاز" : "Client & Device"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "العنوان" : "Title"}</th>
                  <th className="px-5 py-3 text-end">{isAr ? "الإجمالي" : "Total"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "صالح حتى" : "Valid until"}</th>
                  <th className="px-5 py-3 text-start">{isAr ? "الحالة" : "Status"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const st = QUOTE_STATUS_LABELS[r.status] ?? QUOTE_STATUS_LABELS.sent;
                  return (
                    <tr key={r.id} className="transition hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-[#0F766E]">
                        {r.number}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">{r.clientName}</div>
                        <div className="text-xs text-slate-500">
                          {r.manufacturer} {r.model} · S/N {r.serialNumber}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-slate-800">{r.title}</div>
                        {r.clientDecisionNote && (
                          <div className="mt-0.5 text-xs text-slate-500">
                            {isAr ? "رد العميل: " : "Client note: "}
                            {r.clientDecisionNote}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-end font-mono text-xs font-semibold text-slate-900">
                        {Number(r.totalUsd).toFixed(2)} {cur}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">
                        {r.validUntil ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <StatusBadge
                          label={isAr ? st.ar : st.en}
                          tone={st.tone}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title={isAr ? "لا توجد عروض أسعار بعد" : "No repair quotes yet"}
            description={
              isAr
                ? "أنشئ أول عرض سعر لإرساله للعميل للموافقة عليه عبر البوابة."
                : "Create your first repair estimate to send for client approval."
            }
            action={
              can(user.role, "billing:write") ? (
                <Link href="/quotes/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {isAr ? "عرض سعر جديد" : "New quote"}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
