import Link from "next/link";
import { and, desc, eq, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Filter,
  Plus,
  Receipt,
  Search,
  Wallet,
} from "lucide-react";
import { db } from "@/db";
import { clients, invoices } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { todayIso } from "@/lib/pm";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

type InvoiceTab = "all" | "issued" | "overdue" | "paid" | "draft" | "void";

function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const a = new Date(`${earlierIso}T00:00:00Z`).getTime();
  const b = new Date(`${laterIso}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const [user, params, { locale, tr }] = await Promise.all([
    requirePermission("billing:read"),
    searchParams,
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const today = todayIso();

  const rawStatus = params.status ?? "all";
  const activeTab: InvoiceTab = (
    ["all", "issued", "overdue", "paid", "draft", "void"] as const
  ).includes(rawStatus as InvoiceTab)
    ? (rawStatus as InvoiceTab)
    : "all";
  const query = params.q?.trim() || "";
  const page = parsePage(params.page);

  const conditions: SQL[] = [];
  if (activeTab === "overdue") {
    conditions.push(eq(invoices.status, "issued"));
    conditions.push(lt(invoices.dueDate, today));
  } else if (activeTab !== "all") {
    conditions.push(eq(invoices.status, activeTab));
  }

  if (query) {
    const pattern = `%${query}%`;
    const match = or(
      ilike(invoices.number, pattern),
      ilike(clients.name, pattern),
    );
    if (match) conditions.push(match);
  }

  const [fetched, [kpis]] = await Promise.all([
    db
      .select({
        id: invoices.id,
        number: invoices.number,
        status: invoices.status,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        subtotalUsd: invoices.subtotalUsd,
        taxUsd: invoices.taxUsd,
        totalUsd: invoices.totalUsd,
        clientName: clients.name,
      })
      .from(invoices)
      .innerJoin(clients, eq(invoices.clientId, clients.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(invoices.createdAt))
      .limit(DEFAULT_PAGE_SIZE + 1)
      .offset(pageOffset(page)),
    db
      .select({
        totalCount: sql<number>`count(*)::int`,
        outstandingTotal: sql<string>`coalesce(sum(${invoices.totalUsd}) filter (where ${invoices.status} = 'issued'), 0)`,
        outstandingCount: sql<number>`count(*) filter (where ${invoices.status} = 'issued')::int`,
        overdueTotal: sql<string>`coalesce(sum(${invoices.totalUsd}) filter (where ${invoices.status} = 'issued' and ${invoices.dueDate} < ${today}), 0)`,
        overdueCount: sql<number>`count(*) filter (where ${invoices.status} = 'issued' and ${invoices.dueDate} < ${today})::int`,
        paidTotal: sql<string>`coalesce(sum(${invoices.totalUsd}) filter (where ${invoices.status} = 'paid'), 0)`,
        paidCount: sql<number>`count(*) filter (where ${invoices.status} = 'paid')::int`,
        draftCount: sql<number>`count(*) filter (where ${invoices.status} = 'draft')::int`,
      })
      .from(invoices),
  ]);

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  const tabs: { key: InvoiceTab; label: string; badge?: number }[] = [
    { key: "all", label: isAr ? "الكل" : "All" },
    { key: "issued", label: isAr ? "صادرة" : "Issued", badge: kpis.outstandingCount || undefined },
    { key: "overdue", label: isAr ? "متأخرة" : "Overdue", badge: kpis.overdueCount || undefined },
    { key: "paid", label: isAr ? "مدفوعة" : "Paid" },
    { key: "draft", label: isAr ? "مسودة" : "Draft", badge: kpis.draftCount || undefined },
    { key: "void", label: isAr ? "ملغاة" : "Void" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? "الفواتير والمستحقات" : "Invoices & Accounts Receivable"}
        description={
          isAr
            ? "إدارة فواتير العقود وأوامر العمل ومتابعة التحصيل والمتأخرات وتصدير ملفات PDF."
            : "Manage service contract and work-order invoices, track receivables, and export vector PDFs."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/api/reports/billing?format=pdf"
              target="_blank"
              className={buttonSecondaryClass}
            >
              <FileText className="h-4 w-4 text-[#0F766E]" />
              {isAr ? "تقرير PDF" : "PDF Report"}
            </Link>
            <Link
              href="/api/reports/billing?format=csv"
              className={buttonSecondaryClass}
            >
              <FileSpreadsheet className="h-4 w-4 text-[#0F766E]" />
              CSV
            </Link>
            {can(user.role, "billing:write") && (
              <Link href="/invoices/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {tr("New invoice")}
              </Link>
            )}
          </div>
        }
      />

      {/* Clickable AR KPI Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={isAr ? "إجمالي المستحقات (غير مدفوعة)" : "Total Outstanding (AR)"}
          value={`${Number(kpis.outstandingTotal).toFixed(2)} USD`}
          sublabel={
            isAr
              ? `${kpis.outstandingCount} فاتورة صادرة بانتظار السداد`
              : `${kpis.outstandingCount} issued invoice(s) awaiting payment`
          }
          href="/invoices?status=issued"
          icon={<Wallet className="h-4 w-4" />}
          tone="default"
        />
        <StatCard
          label={isAr ? "المبالغ المتأخرة" : "Overdue Amount"}
          value={`${Number(kpis.overdueTotal).toFixed(2)} USD`}
          sublabel={
            isAr
              ? `${kpis.overdueCount} فاتورة تجاوزت تاريخ الاستحقاق`
              : `${kpis.overdueCount} invoice(s) past due date`
          }
          href="/invoices?status=overdue"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={kpis.overdueCount > 0 ? "danger" : "default"}
        />
        <StatCard
          label={isAr ? "إجمالي المحصّل (المدفوع)" : "Collected (Paid)"}
          value={`${Number(kpis.paidTotal).toFixed(2)} USD`}
          sublabel={
            isAr
              ? `${kpis.paidCount} فاتورة مدفوعة بالكامل`
              : `${kpis.paidCount} paid invoice(s)`
          }
          href="/invoices?status=paid"
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="teal"
        />
        <StatCard
          label={isAr ? "إجمالي الفواتير" : "Total Invoices"}
          value={kpis.totalCount}
          sublabel={
            isAr
              ? `${kpis.draftCount} مسودة قيد الإعداد`
              : `${kpis.draftCount} draft(s) in progress`
          }
          href="/invoices"
          icon={<Receipt className="h-4 w-4" />}
          tone="default"
        />
      </section>

      {/* Status Filter Pills + Faceted Search */}
      <Card className="p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              const href =
                tab.key === "all"
                  ? query
                    ? `/invoices?q=${encodeURIComponent(query)}`
                    : "/invoices"
                  : `/invoices?status=${tab.key}${query ? `&q=${encodeURIComponent(query)}` : ""}`;
              return (
                <Link
                  key={tab.key}
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-[#0B2545] text-white dark:bg-[#0F766E]"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        tab.key === "overdue"
                          ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                          : active
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          <form
            action="/invoices"
            className="flex flex-wrap items-center gap-2"
          >
            {activeTab !== "all" && (
              <input type="hidden" name="status" value={activeTab} />
            )}
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                name="q"
                defaultValue={query}
                placeholder={
                  isAr ? "ابحث برقم الفاتورة أو اسم العميل…" : "Search invoice # or client…"
                }
                className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pe-3 ps-9 text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Filter className="h-3.5 w-3.5" />
              {tr("Apply")}
            </button>
            {(query || activeTab !== "all") && (
              <Link
                href="/invoices"
                className="px-1.5 text-xs font-medium text-slate-500 underline hover:text-slate-900"
              >
                {tr("Reset")}
              </Link>
            )}
          </form>
        </div>
      </Card>

      {/* Invoices Data Table */}
      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Client")}</th>
                  <th className="px-5 py-3 text-start">{tr("Issued")}</th>
                  <th className="px-5 py-3 text-start">{tr("Due")}</th>
                  <th className="px-5 py-3 text-start">{tr("Total")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const isOverdue =
                    row.status === "issued" &&
                    row.dueDate !== null &&
                    row.dueDate < today;
                  const overdueDays =
                    isOverdue && row.dueDate
                      ? daysBetweenIso(row.dueDate, today)
                      : 0;
                  const displayStatus = isOverdue ? "overdue" : row.status;

                  return (
                    <tr
                      key={row.id}
                      className="transition hover:bg-slate-50/70"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <Link
                          href={`/invoices/${row.id}`}
                          className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                        >
                          {row.number ?? (isAr ? "مسودة" : "Draft")}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {row.clientName}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                        {row.issueDate ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div
                          className={`font-mono text-xs ${
                            isOverdue
                              ? "font-semibold text-rose-600"
                              : "text-slate-600"
                          }`}
                        >
                          {row.dueDate ?? "—"}
                        </div>
                        {isOverdue && (
                          <div className="mt-0.5 text-[11px] font-medium text-rose-600">
                            {isAr
                              ? `متأخرة منذ ${overdueDays} يوم`
                              : `${overdueDays}d overdue`}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="font-mono text-xs font-semibold text-slate-900">
                          {row.totalUsd} USD
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {isAr ? "ضريبة" : "Tax"}: {row.taxUsd} USD
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <StatusBadge
                          label={displayStatus}
                          tone={statusTone(displayStatus)}
                        />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-end">
                        <div className="inline-flex items-center gap-3">
                          <Link
                            href={`/invoices/${row.id}`}
                            className="text-xs font-medium text-[#0F766E] hover:underline"
                          >
                            {tr("View")}
                          </Link>
                          {row.number && (
                            <Link
                              href={`/invoices/${row.id}/pdf`}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              PDF
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title={
              isAr ? "لا توجد فواتير مطابقة" : "No invoices found"
            }
            description={
              query || activeTab !== "all"
                ? isAr
                  ? "جرّب تغيير التصفية أو مسح البحث."
                  : "Try adjusting or resetting your filters."
                : isAr
                  ? "أصدر فاتورة من أوامر العمل المكتملة ورسوم العقود المستحقة."
                  : "Issue an invoice from resolved work orders and active contract fee periods."
            }
            action={
              can(user.role, "billing:write") ? (
                <Link href="/invoices/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("New invoice")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination
        basePath="/invoices"
        params={{
          status: activeTab === "all" ? undefined : activeTab,
          q: query || undefined,
        }}
        page={page}
        hasMore={hasMore}
      />
    </div>
  );
}
