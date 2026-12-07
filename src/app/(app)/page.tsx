import Link from "next/link";
import { and, count, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import {
  Wrench,
  AlertTriangle,
  UserCheck,
  CalendarClock,
  Gauge,
  Award,
  Package,
  LifeBuoy,
  Receipt,
  Clock,
  ShieldAlert,
  Plus,
  ArrowRight,
  CheckCircle2,
  Activity,
} from "lucide-react";
import { db } from "@/db";
import {
  calibrationRecords,
  deviceModels,
  devices,
  invoices,
  parts,
  pmPlans,
  pmSchedules,
  referenceStandards,
  stockLevels,
  tickets,
  users,
  workOrders,
} from "@/db/schema";
import { requireStaffUser } from "@/lib/session";
import { can } from "@/lib/rbac";
import { todayIso } from "@/lib/pm";
import { getI18n } from "@/lib/i18n/server";
import {
  WORK_ORDER_PRIORITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
} from "@/lib/work-orders";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";

const OPEN_WO_STATUSES = [
  "open",
  "assigned",
  "in_progress",
  "awaiting_parts",
] as const;

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default async function DashboardPage() {
  const [user, { locale, t }] = await Promise.all([
    requireStaffUser(),
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const today = todayIso();
  const in30 = addDaysIso(today, 30);
  const showBilling = can(user.role, "billing:read");
  const showAdmin = can(user.role, "users:manage");

  const [
    [openWo],
    [urgentWo],
    [myWo],
    [overduePm],
    [openTickets],
    [expiringStandards],
    lowStockRows,
    latestCalibrations,
    recentWo,
    unpaid,
    [pendingPortal],
    woAnalyticsRows,
    [totalActivePm],
  ] = await Promise.all([
    db
      .select({ n: count() })
      .from(workOrders)
      .where(inArray(workOrders.status, [...OPEN_WO_STATUSES])),
    db
      .select({ n: count() })
      .from(workOrders)
      .where(
        and(
          inArray(workOrders.status, [...OPEN_WO_STATUSES]),
          inArray(workOrders.priority, ["high", "urgent"]),
        ),
      ),
    db
      .select({ n: count() })
      .from(workOrders)
      .where(
        and(
          inArray(workOrders.status, [...OPEN_WO_STATUSES]),
          eq(workOrders.assignedTechnicianId, user.id),
        ),
      ),
    db
      .select({ n: count() })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .where(
        and(
          isNull(pmSchedules.workOrderId),
          isNull(pmSchedules.completedAt),
          lte(pmSchedules.dueDate, today),
          eq(pmPlans.active, true),
        ),
      ),
    db
      .select({ n: count() })
      .from(tickets)
      .where(inArray(tickets.status, ["open", "in_progress"])),
    db
      .select({ n: count() })
      .from(referenceStandards)
      .where(lte(referenceStandards.certificateExpiry, in30)),
    db
      .select({
        id: parts.id,
        minStock: parts.minStock,
        onHand: sql<number>`coalesce(sum(${stockLevels.quantity}), 0)::int`,
      })
      .from(parts)
      .leftJoin(stockLevels, eq(stockLevels.partId, parts.id))
      .groupBy(parts.id, parts.minStock),
    db
      .selectDistinctOn([calibrationRecords.deviceId], {
        deviceId: calibrationRecords.deviceId,
        nextDueDate: calibrationRecords.nextDueDate,
      })
      .from(calibrationRecords)
      .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
      .where(eq(devices.status, "in_service"))
      .orderBy(
        calibrationRecords.deviceId,
        desc(calibrationRecords.performedAt),
        desc(calibrationRecords.createdAt),
      ),
    db
      .select({
        id: workOrders.id,
        number: workOrders.number,
        status: workOrders.status,
        priority: workOrders.priority,
        openedAt: workOrders.openedAt,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serialNumber: devices.serialNumber,
        technician: users.name,
      })
      .from(workOrders)
      .innerJoin(devices, eq(workOrders.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
      .where(inArray(workOrders.status, [...OPEN_WO_STATUSES]))
      .orderBy(
        sql`case ${workOrders.priority} when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end`,
        desc(workOrders.openedAt),
      )
      .limit(8),
    showBilling
      ? db
          .select({
            n: count(),
            total: sql<string>`coalesce(sum(${invoices.totalUsd}), 0)`,
            overdue: sql<number>`count(*) filter (where ${invoices.dueDate} < ${today})::int`,
          })
          .from(invoices)
          .where(eq(invoices.status, "issued"))
      : Promise.resolve([{ n: 0, total: "0", overdue: 0 }]),
    showAdmin
      ? db
          .select({ n: count() })
          .from(users)
          .where(and(eq(users.role, "client"), eq(users.approvalStatus, "pending")))
      : Promise.resolve([{ n: 0 }]),
    db
      .select({
        type: workOrders.type,
        status: workOrders.status,
        openedAt: workOrders.openedAt,
        closedAt: workOrders.closedAt,
      })
      .from(workOrders),
    db
      .select({ n: count() })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .where(eq(pmPlans.active, true)),
  ]);

  // Executive HTM KPIs: MTTR, PM Compliance %, Resolution Rate %, 6-month trend
  const resolvedWos = woAnalyticsRows.filter(
    (w) =>
      w.status === "resolved" ||
      w.status === "closed" ||
      w.status === "invoiced",
  );
  const mttrSamples = resolvedWos
    .filter((w) => w.closedAt)
    .map(
      (w) =>
        Math.max(0, w.closedAt!.getTime() - w.openedAt.getTime()) /
        (1000 * 60 * 60),
    );
  const mttrHours =
    mttrSamples.length > 0
      ? Math.round(
          (mttrSamples.reduce((a, b) => a + b, 0) / mttrSamples.length) * 10,
        ) / 10
      : null;
  const resolutionRatePct =
    woAnalyticsRows.length > 0
      ? Math.round((resolvedWos.length / woAnalyticsRows.length) * 100)
      : 100;
  const pmCompliancePct =
    totalActivePm.n > 0
      ? Math.max(
          0,
          Math.round(((totalActivePm.n - overduePm.n) / totalActivePm.n) * 100),
        )
      : 100;

  // Build last 6 months trend buckets (YYYY-MM)
  const nowDate = new Date();
  const trendMonths = Array.from({ length: 6 }, (_, idx) => {
    const d = new Date(
      Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() - (5 - idx), 1),
    );
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString(isAr ? "ar-EG" : "en-US", {
      month: "short",
      timeZone: "UTC",
    });
    return { key, label, corrective: 0, preventive: 0 };
  });
  const trendMap = new Map(trendMonths.map((m) => [m.key, m]));
  for (const w of woAnalyticsRows) {
    const k = w.openedAt.toISOString().slice(0, 7);
    const bucket = trendMap.get(k);
    if (!bucket) continue;
    if (w.type === "preventive") bucket.preventive++;
    else bucket.corrective++;
  }
  const maxTrend = Math.max(
    1,
    ...trendMonths.map((m) => m.corrective + m.preventive),
  );

  const lowStock = lowStockRows.filter((p) => p.onHand <= p.minStock).length;
  const calibrationsDue = latestCalibrations.filter(
    (c) => c.nextDueDate !== null && c.nextDueDate <= in30,
  ).length;
  const unpaidRow = unpaid[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("dashboard.title")}
        description={
          isAr
            ? `مرحباً ${user.name}. نظرة فورية على الصيانة والمعايرة والمخزون بتاريخ ${today}.`
            : `Welcome back, ${user.name}. Live service, calibration, and inventory overview for ${today}.`
        }
        actions={
          <>
            {can(user.role, "devices:write") && (
              <Link href="/calibrations/new" className={buttonSecondaryClass}>
                <Gauge className="h-4 w-4 text-[#0F766E]" />
                {t("page.calibrations.new")}
              </Link>
            )}
            {can(user.role, "devices:write") && (
              <Link href="/work-orders/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {t("shell.newWorkOrder")}
              </Link>
            )}
          </>
        }
      />

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("dashboard.openWorkOrders")}
          value={openWo.n}
          sublabel={
            isAr
              ? "أعمال الصيانة التصحيحية والوقائية النشطة"
              : "Active corrective & preventive jobs"
          }
          href="/work-orders"
          icon={<Wrench className="h-4 w-4" />}
          tone="default"
        />
        <StatCard
          label={isAr ? "أولوية عالية / عاجلة" : "High / urgent priority"}
          value={urgentWo.n}
          sublabel={
            isAr
              ? "تتطلب تدخلاً إكلينيكياً فورياً"
              : "Requires immediate clinical attention"
          }
          href="/work-orders?priority=urgent"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={urgentWo.n > 0 ? "danger" : "default"}
        />
        <StatCard
          label={isAr ? "معيّنة لي" : "Assigned to me"}
          value={myWo.n}
          sublabel={isAr ? "قائمة مهامك الميدانية" : "Your active field queue"}
          href={`/work-orders?technician=${user.id}`}
          icon={<UserCheck className="h-4 w-4" />}
          tone="teal"
        />
        <StatCard
          label={isAr ? "صيانة وقائية مستحقة / متأخرة" : "PM due / overdue"}
          value={overduePm.n}
          sublabel={
            isAr
              ? "مواعيد مجدولة بانتظار أمر عمل"
              : "Scheduled occurrences awaiting WO"
          }
          href="/pm"
          icon={<CalendarClock className="h-4 w-4" />}
          tone={overduePm.n > 0 ? "warn" : "default"}
        />
      </section>

      {/* Secondary Compliance, Inventory & Billing Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("dashboard.calibrationsDue")}
          value={calibrationsDue}
          sublabel={
            isAr
              ? "أجهزة عيون قيد الخدمة"
              : "In-service ophthalmic devices"
          }
          href="/calibrations"
          icon={<Gauge className="h-4 w-4" />}
          tone={calibrationsDue > 0 ? "warn" : "teal"}
        />
        <StatCard
          label={
            isAr
              ? "معايير مرجعية تنتهي خلال 30 يوماً"
              : "Standards expiring ≤ 30 days"
          }
          value={expiringStandards.n}
          sublabel={
            isAr
              ? "شهادات أجهزة القياس المرجعية"
              : "Reference instrument certificates"
          }
          href="/reference-standards"
          icon={<Award className="h-4 w-4" />}
          tone={expiringStandards.n > 0 ? "warn" : "default"}
        />
        <StatCard
          label={t("dashboard.lowStockParts")}
          value={lowStock}
          sublabel={isAr ? "تنبيهات حد إعادة الطلب" : "Reorder point alerts"}
          href="/parts"
          icon={<Package className="h-4 w-4" />}
          tone={lowStock > 0 ? "warn" : "default"}
        />
        <StatCard
          label={t("dashboard.openTickets")}
          value={openTickets.n}
          sublabel={
            isAr
              ? "بلاغات الأعطال من العيادات"
              : "Clinic-reported equipment issues"
          }
          href="/tickets"
          icon={<LifeBuoy className="h-4 w-4" />}
          tone={openTickets.n > 0 ? "teal" : "default"}
        />
      </section>

      {(showBilling || showAdmin) && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {showBilling && (
            <>
              <StatCard
                label={isAr ? "فواتير غير مدفوعة" : "Unpaid invoices"}
                value={`${Number(unpaidRow.total).toFixed(2)} USD`}
                sublabel={
                  isAr
                    ? `${unpaidRow.n} فاتورة صادرة`
                    : `${unpaidRow.n} issued invoice${unpaidRow.n === 1 ? "" : "s"}`
                }
                href="/invoices"
                icon={<Receipt className="h-4 w-4" />}
                tone="default"
              />
              <StatCard
                label={t("dashboard.overdueInvoices")}
                value={unpaidRow.overdue}
                sublabel={isAr ? "تجاوزت تاريخ الاستحقاق" : "Past due date"}
                href="/invoices"
                icon={<Clock className="h-4 w-4" />}
                tone={unpaidRow.overdue > 0 ? "danger" : "default"}
              />
            </>
          )}
          {showAdmin && (
            <StatCard
              label={
                isAr
                  ? "مستخدمو بوابة بانتظار الموافقة"
                  : "Portal users awaiting approval"
              }
              value={pendingPortal.n}
              sublabel={
                isAr
                  ? "طلبات تسجيل ذاتي معلقة"
                  : "Pending client self-registrations"
              }
              href="/portal-users"
              icon={<ShieldAlert className="h-4 w-4" />}
              tone={pendingPortal.n > 0 ? "warn" : "default"}
            />
          )}
        </section>
      )}

      {/* Executive HTM Performance & 6-Month Trend */}
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-slate-900">
              {isAr
                ? "مؤشرات الأداء التنفيذية واتجاه أوامر العمل (6 أشهر)"
                : "Executive HTM performance & 6-month work order trend"}
            </h2>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0B2545] dark:bg-sky-400" />
              {isAr ? "تصحيحي" : "Corrective"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0F766E] dark:bg-teal-400" />
              {isAr ? "وقائي" : "Preventive"}
            </span>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="grid grid-cols-3 gap-3 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1526]">
              <p className="text-[11px] font-medium text-slate-500">
                {isAr ? "متوسط زمن الإصلاح (MTTR)" : "Mean Time to Repair"}
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
                {mttrHours !== null
                  ? isAr
                    ? `${mttrHours} س`
                    : `${mttrHours}h`
                  : "—"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1526]">
              <p className="text-[11px] font-medium text-slate-500">
                {isAr ? "الالتزام بالوقائي" : "PM Compliance"}
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-[#0F766E] dark:text-teal-400">
                {pmCompliancePct}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1526]">
              <p className="text-[11px] font-medium text-slate-500">
                {isAr ? "نسبة الإنجاز" : "Resolution Rate"}
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {resolutionRatePct}%
              </p>
            </div>
          </div>

          <div className="flex h-28 items-end gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-4 pb-3 pt-4 dark:border-slate-800 dark:bg-[#0B1526] lg:col-span-7">
            {trendMonths.map((m) => {
              const total = m.corrective + m.preventive;
              const corrH = Math.round((m.corrective / maxTrend) * 100);
              const pmH = Math.round((m.preventive / maxTrend) * 100);
              return (
                <div
                  key={m.key}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                  title={`${m.label}: ${m.corrective} corrective, ${m.preventive} preventive`}
                >
                  <span className="font-mono text-[10px] text-slate-500">
                    {total > 0 ? total : ""}
                  </span>
                  <div className="flex h-16 w-full max-w-9 flex-col justify-end overflow-hidden rounded-t-md bg-slate-200/60 dark:bg-slate-800/70">
                    {pmH > 0 && (
                      <div
                        className="w-full bg-[#0F766E] dark:bg-teal-400"
                        style={{ height: `${pmH}%` }}
                      />
                    )}
                    {corrH > 0 && (
                      <div
                        className="w-full bg-[#0B2545] dark:bg-sky-400"
                        style={{ height: `${corrH}%` }}
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-medium text-slate-500">
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Prioritized Work Orders Queue */}
      <Card>
        <CardHeader
          title={
            isAr ? "قائمة أوامر العمل ذات الأولوية" : "Priority work order queue"
          }
          description={
            isAr
              ? "أوامر العمل المفتوحة مرتبة حسب درجة الاستعجال."
              : "Open corrective and preventive work orders sorted by urgency."
          }
          action={
            <Link
              href="/work-orders"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#0B2545]"
            >
              {t("dashboard.viewAll")}
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          }
        />
        {recentWo.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">
                    {isAr ? "أمر العمل" : "Work order"}
                  </th>
                  <th className="px-5 py-3 text-start">
                    {isAr ? "جهاز طب العيون" : "Ophthalmic device"}
                  </th>
                  <th className="px-5 py-3 text-start">
                    {t("common.priority")}
                  </th>
                  <th className="px-5 py-3 text-start">
                    {t("common.status")}
                  </th>
                  <th className="px-5 py-3 text-start">
                    {isAr ? "المهندس المعيّن" : "Assigned engineer"}
                  </th>
                  <th className="px-5 py-3 text-start">
                    {isAr ? "تاريخ الفتح" : "Opened"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentWo.map((wo) => (
                  <tr
                    key={wo.id}
                    className="transition hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/work-orders/${wo.id}`}
                        className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E] hover:decoration-[#0F766E]"
                      >
                        {wo.number}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {wo.manufacturer} {wo.model}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        S/N {wo.serialNumber}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={t(
                          `status.${wo.priority}`,
                          WORK_ORDER_PRIORITY_LABELS[wo.priority],
                        )}
                        tone={statusTone(wo.priority)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={t(
                          `status.${wo.status}`,
                          WORK_ORDER_STATUS_LABELS[wo.status],
                        )}
                        tone={statusTone(wo.status)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                      {wo.technician ?? (
                        <span className="text-slate-400">
                          {t("common.unassigned")}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-500">
                      {wo.openedAt.toISOString().slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
            title={isAr ? "كل شيء على ما يرام" : "All caught up"}
            description={
              isAr
                ? "لا توجد أوامر عمل مفتوحة حالياً."
                : "There are no open work orders in the queue right now."
            }
            action={
              can(user.role, "devices:write") ? (
                <Link href="/work-orders/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {t("shell.newWorkOrder")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
