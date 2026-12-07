import Link from "next/link";
import { asc, inArray } from "drizzle-orm";
import {
  FileText,
  FileSpreadsheet,
  CalendarClock,
  Microscope,
  Gauge,
  Package,
  Receipt,
  ClipboardList,
  Filter,
  UserCheck,
} from "lucide-react";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireStaffUser } from "@/lib/session";
import { can } from "@/lib/rbac";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { todayIso } from "@/lib/pm";
import {
  buildReport,
  isIsoDate,
  type ReportType,
} from "@/lib/reports/builder";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    range?: string;
    from?: string;
    to?: string;
    technicianId?: string;
  }>;
}) {
  const [user, params, { locale, tr }] = await Promise.all([
    requireStaffUser(),
    searchParams,
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const showBilling = can(user.role, "billing:read");
  const canManageTeam =
    user.role === "admin" || user.role === "service_manager";
  const today = todayIso();

  const allReportDefs: {
    id: ReportType;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    shortLabel: string;
    description: string;
    visible: boolean;
  }[] = [
    {
      id: "dispatch",
      icon: ClipboardList,
      title: isAr
        ? "تقرير عمل اليوم وتذاكر العملاء"
        : "Daily Field Dispatch & Open Tickets",
      shortLabel: isAr ? "العمل والتذاكر" : "Dispatch & Tickets",
      description: isAr
        ? "التذاكر المفتوحة، أوامر العمل الجارية، ومواعيد الصيانة الوقائية."
        : "Open client tickets, active work orders, and due/overdue PMs.",
      visible: true,
    },
    {
      id: "devices",
      icon: Microscope,
      title: isAr
        ? "سجل الأصول والأجهزة الإكلينيكية"
        : "Equipment Inventory & Asset Register",
      shortLabel: isAr ? "سجل الأجهزة" : "Asset Register",
      description: isAr
        ? "أجهزة طب العيون مع الأرقام التسلسلية وتصنيف المخاطر والضمان."
        : "Master ophthalmic inventory with serials, risk classes, and warranty.",
      visible: true,
    },
    {
      id: "pm-compliance",
      icon: CalendarClock,
      title: isAr
        ? "تقرير الالتزام بالصيانة الوقائية (ISO 13485)"
        : "PM Compliance & Audit Report",
      shortLabel: isAr ? "الصيانة الوقائية" : "PM Compliance",
      description: isAr
        ? "نسبة الالتزام بالصيانة الوقائية والمواعيد المتأخرة والمكتملة."
        : "ISO 13485 / Joint Commission PM compliance percentage and schedule.",
      visible: true,
    },
    {
      id: "calibrations",
      icon: Gauge,
      title: isAr
        ? "تقرير تتبع المعايرات والشهادات"
        : "Calibration Traceability Register",
      shortLabel: isAr ? "المعايرات" : "Calibrations",
      description: isAr
        ? "سجل المعايرات مع نتائج النجاح والفشل وشهادات المعايير المرجعية."
        : "Metrology records, Pass/Fail outcomes, and reference standard certs.",
      visible: true,
    },
    {
      id: "inventory",
      icon: Package,
      title: isAr
        ? "تقييم مخزون قطع الغيار وتنبيهات النقص"
        : "Spare Parts Valuation & Low-Stock Report",
      shortLabel: isAr ? "مخزون القطع" : "Parts Inventory",
      description: isAr
        ? "أرصدة قطع الغيار الحالية، تنبيهات النقص، وإجمالي القيمة."
        : "Stock quantities, reorder alerts, and total inventory valuation.",
      visible: true,
    },
    {
      id: "billing",
      icon: Receipt,
      title: isAr
        ? "تقرير الفواتير والإيرادات والمتأخرات"
        : "Billing, Revenue & Overdue Invoices",
      shortLabel: isAr ? "الفواتير والإيرادات" : "Billing & Revenue",
      description: isAr
        ? "الفواتير المحصلة والمستحقة والمتأخرة حسب العميل."
        : "Collected revenue, outstanding receivables, and overdue invoices.",
      visible: showBilling,
    },
    {
      id: "technician-activity",
      icon: UserCheck,
      title: isAr
        ? "تقرير نشاط وأداء الفنيين الشامل"
        : "Technician Activity & Performance Report",
      shortLabel: isAr ? "أداء ونشاط الفنيين" : "Technician Activity",
      description: isAr
        ? "تقرير كامل لكل فني: أوامر العمل، ساعات العمل، MTTR، المعايرات، التذاكر، وحركات المخزون خلال أي فترة."
        : "Full per-technician scorecard: WOs, logged labor, MTTR, calibrations, ticket actions & stock movements.",
      visible: canManageTeam,
    },
  ];
  const reportDefs = allReportDefs.filter((r) => r.visible);

  const validIds = new Set(reportDefs.map((r) => r.id));
  const activeType: ReportType =
    params.type && validIds.has(params.type as ReportType)
      ? (params.type as ReportType)
      : "dispatch";

  // Resolve optional period filter (all | today | week | month | custom)
  let activeRange: "all" | "today" | "week" | "month" | "custom" = "all";
  let fromDate: string | null = null;
  let toDate: string | null = null;

  if (isIsoDate(params.from) && isIsoDate(params.to) && params.from <= params.to) {
    activeRange = "custom";
    fromDate = params.from;
    toDate = params.to;
  } else if (params.range === "today") {
    activeRange = "today";
    fromDate = today;
    toDate = today;
  } else if (params.range === "week") {
    activeRange = "week";
    fromDate = addDaysIso(today, -6);
    toDate = today;
  } else if (params.range === "month") {
    activeRange = "month";
    fromDate = `${today.slice(0, 7)}-01`;
    toDate = today;
  }

  const selectedTechId =
    activeType === "technician-activity" &&
    params.technicianId &&
    isUuid(params.technicianId)
      ? params.technicianId
      : "";

  const [report, staffOptions] = await Promise.all([
    buildReport(
      activeType,
      today,
      locale,
      fromDate,
      toDate,
      selectedTechId || null,
    ),
    activeType === "technician-activity" && canManageTeam
      ? db
          .select({ id: users.id, name: users.name, role: users.role })
          .from(users)
          .where(inArray(users.role, ["technician", "service_manager", "admin"]))
          .orderBy(asc(users.name))
      : Promise.resolve([]),
  ]);

  const techQs = selectedTechId ? `&technicianId=${selectedTechId}` : "";
  const rangeQs =
    (fromDate && toDate ? `&from=${fromDate}&to=${toDate}` : "") + techQs;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? "مركز التقارير (معاينة + PDF و CSV)" : "Reports Center (Preview + PDF & CSV)"}
        description={
          isAr
            ? "اختر التقرير والفترة الزمنية لمعاينة البيانات على الشاشة قبل تحميل ملف PDF متجهي حقيقي أو CSV."
            : "Select any report and time period to preview all rows on screen before exporting a real vector PDF or CSV."
        }
      />

      {/* Report Selector Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {reportDefs.map((rep) => {
          const Icon = rep.icon;
          const active = rep.id === activeType;
          return (
            <Link
              key={rep.id}
              href={`/reports?type=${rep.id}${activeRange !== "all" ? `&range=${activeRange}` : ""}${fromDate && toDate && activeRange === "custom" ? `&from=${fromDate}&to=${toDate}` : ""}`}
              className={`flex items-start gap-3 rounded-xl border p-4 transition ${
                active
                  ? "border-[#0F766E] bg-teal-50/70 shadow-xs ring-1 ring-[#0F766E]/30 dark:border-teal-500/70 dark:bg-[#0D2330]"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-[#0F1B2D]"
              }`}
            >
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  active
                    ? "bg-[#0F766E] text-white"
                    : "bg-teal-50 text-[#0F766E]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  {rep.shortLabel}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                  {rep.description}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Live On-Screen Report Preview Card */}
      {report && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {report.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{report.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/api/reports/${report.type}?format=pdf${rangeQs}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#13315C] dark:bg-[#0F766E] dark:hover:bg-[#115E59]"
              >
                <FileText className="h-4 w-4" />
                {isAr ? "تحميل PDF (حقيقي)" : "Download PDF"}
              </Link>
              <Link
                href={`/api/reports/${report.type}?format=csv${rangeQs}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#0F766E]" />
                CSV
              </Link>
            </div>
          </div>

          {/* Period Filter Bar (for date-based reports) */}
          {report.supportsDateRange && (
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 bg-slate-50/50 px-5 py-3 dark:bg-[#0B1526]">
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                {[
                  { key: "all", label: isAr ? "الكل / النشط" : "All / Active" },
                  { key: "today", label: isAr ? "اليوم" : "Today" },
                  { key: "week", label: isAr ? "آخر 7 أيام" : "Last 7 days" },
                  { key: "month", label: isAr ? "هذا الشهر" : "This month" },
                ].map((preset) => (
                  <Link
                    key={preset.key}
                    href={`/reports?type=${activeType}${preset.key !== "all" ? `&range=${preset.key}` : ""}${techQs}`}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      activeRange === preset.key
                        ? "bg-[#0B2545] text-white"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {preset.label}
                  </Link>
                ))}
              </div>

              <form action="/reports" className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="type" value={activeType} />
                {activeType === "technician-activity" && staffOptions.length > 0 && (
                  <div>
                    <label
                      htmlFor="rep-tech"
                      className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                    >
                      {isAr ? "الفني / المهندس" : "Technician"}
                    </label>
                    <select
                      id="rep-tech"
                      name="technicianId"
                      defaultValue={selectedTechId}
                      className="mt-0.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">
                        {isAr ? "جميع الفنيين (الفريق بالكامل)" : "All technicians (Team)"}
                      </option>
                      {staffOptions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label
                    htmlFor="rep-from"
                    className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    {isAr ? "من" : "From"}
                  </label>
                  <input
                    id="rep-from"
                    name="from"
                    type="date"
                    defaultValue={fromDate ?? today}
                    className="mt-0.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rep-to"
                    className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    {isAr ? "إلى" : "To"}
                  </label>
                  <input
                    id="rep-to"
                    name="to"
                    type="date"
                    defaultValue={toDate ?? today}
                    className="mt-0.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-[30px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Filter className="h-3 w-3" />
                  {tr("Apply")}
                </button>
              </form>
            </div>
          )}

          {/* KPI Summary Strip */}
          {report.summary.length > 0 && (
            <div className="grid grid-cols-2 gap-3 border-b border-slate-100 px-5 py-4 sm:grid-cols-3 lg:grid-cols-5">
              {report.summary.map((s) => (
                <div
                  key={s.label}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-700 dark:bg-[#0B1526]"
                >
                  <div className="text-[11px] font-medium text-slate-500">
                    {s.label}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900">
                    {s.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* On-Screen Preview Table */}
          {report.rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {report.columns.map((col) => (
                      <th key={col.label} className="px-4 py-3 text-start">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="transition hover:bg-slate-50/70">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`px-4 py-2.5 text-xs ${
                            cIdx === 0
                              ? "font-medium text-slate-900"
                              : "text-slate-600"
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              {isAr
                ? "لا توجد سجلات مطابقة لهذا التقرير في الفترة المختارة."
                : "No records found for this report in the selected period."}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
