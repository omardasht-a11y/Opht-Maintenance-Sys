import Link from "next/link";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import {
  Microscope,
  LifeBuoy,
  Wrench,
  Plus,
  ArrowRight,
  ClipboardList,
} from "lucide-react";
import { db } from "@/db";
import { devices, sites, tickets, workOrders } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { TICKET_STATUS_LABELS } from "@/lib/tickets";
import { WORK_ORDER_STATUS_LABELS } from "@/lib/work-orders";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { buttonClass } from "@/lib/form-state";

export default async function PortalHomePage() {
  const [user, { locale, t }] = await Promise.all([
    requirePortalUser(),
    getI18n(),
  ]);
  const isAr = locale === "ar";

  const [[{ deviceCount }], [{ openTickets }], recentTickets, recentWorkOrders] =
    await Promise.all([
      db
        .select({ deviceCount: count() })
        .from(devices)
        .innerJoin(sites, eq(devices.siteId, sites.id))
        .where(eq(sites.clientId, user.clientId)),
      db
        .select({ openTickets: count() })
        .from(tickets)
        .where(
          and(
            eq(tickets.clientId, user.clientId),
            inArray(tickets.status, ["open", "in_progress"]),
          ),
        ),
      db
        .select({
          id: tickets.id,
          number: tickets.number,
          title: tickets.title,
          status: tickets.status,
          createdAt: tickets.createdAt,
        })
        .from(tickets)
        .where(eq(tickets.clientId, user.clientId))
        .orderBy(desc(tickets.createdAt))
        .limit(5),
      db
        .select({
          id: workOrders.id,
          number: workOrders.number,
          faultReport: workOrders.faultReport,
          status: workOrders.status,
          openedAt: workOrders.openedAt,
        })
        .from(workOrders)
        .innerJoin(devices, eq(workOrders.deviceId, devices.id))
        .innerJoin(sites, eq(devices.siteId, sites.id))
        .where(eq(sites.clientId, user.clientId))
        .orderBy(desc(workOrders.openedAt))
        .limit(5),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("page.portal.overview.title")}
        description={
          isAr
            ? `مرحباً ${user.name}. تابع أجهزة عيادتك وتذاكر الدعم وتقارير الصيانة.`
            : `Welcome, ${user.name}. Track your clinic's ophthalmic equipment, support tickets, and service reports.`
        }
        actions={
          <Link href="/portal/tickets/new" className={buttonClass}>
            <Plus className="h-4 w-4" />
            {t("shell.reportIssue")}
          </Link>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label={isAr ? "الأجهزة المسجلة" : "Registered devices"}
          value={deviceCount}
          sublabel={
            isAr ? "الأجهزة النشطة في فروعك" : "Active equipment at your sites"
          }
          href="/portal/devices"
          icon={<Microscope className="h-4 w-4" />}
          tone="default"
        />
        <StatCard
          label={isAr ? "تذاكر الدعم المفتوحة" : "Open support tickets"}
          value={openTickets}
          sublabel={
            isAr ? "قيد المراجعة أو الصيانة" : "Currently in review or service"
          }
          href="/portal/tickets"
          icon={<LifeBuoy className="h-4 w-4" />}
          tone={openTickets > 0 ? "teal" : "default"}
        />
        <StatCard
          label={isAr ? "أحدث أوامر العمل" : "Recent work orders"}
          value={recentWorkOrders.length}
          sublabel={isAr ? "آخر زيارات الصيانة" : "Latest engineering visits"}
          href="/portal/work-orders"
          icon={<Wrench className="h-4 w-4" />}
          tone="default"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={isAr ? "أحدث تذاكر الدعم" : "Recent support tickets"}
            action={
              <Link
                href="/portal/tickets"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#0B2545]"
              >
                {t("dashboard.viewAll")}
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            }
          />
          {recentTickets.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {recentTickets.map((tk) => (
                <li
                  key={tk.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/portal/tickets/${tk.id}`}
                      className="block truncate text-sm font-medium text-slate-900 hover:text-[#0F766E]"
                    >
                      <span className="me-2 font-mono text-xs text-slate-500">
                        {tk.number}
                      </span>
                      {tk.title}
                    </Link>
                    <p className="mt-0.5 font-mono text-xs text-slate-400">
                      {tk.createdAt.toISOString().slice(0, 10)}
                    </p>
                  </div>
                  <StatusBadge
                    label={t(
                      `status.${tk.status}`,
                      TICKET_STATUS_LABELS[tk.status],
                    )}
                    tone={statusTone(tk.status)}
                    className="shrink-0"
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<LifeBuoy className="h-5 w-5" />}
              title={
                isAr ? "لا توجد تذاكر دعم بعد" : "No support tickets yet"
              }
              description={
                isAr
                  ? "أرسل تذكرة في أي وقت يحتاج فيه جهاز لفحص أو صيانة."
                  : "Submit a ticket anytime an ophthalmic instrument needs inspection or repair."
              }
              action={
                <Link href="/portal/tickets/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {t("shell.reportIssue")}
                </Link>
              }
            />
          )}
        </Card>

        <Card>
          <CardHeader
            title={isAr ? "أحدث سجل الصيانة" : "Recent service history"}
            action={
              <Link
                href="/portal/work-orders"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#0B2545]"
              >
                {t("dashboard.viewAll")}
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            }
          />
          {recentWorkOrders.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {recentWorkOrders.map((w) => (
                <li
                  key={w.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/portal/work-orders/${w.id}`}
                      className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                    >
                      {w.number}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {w.faultReport}
                    </p>
                  </div>
                  <StatusBadge
                    label={t(
                      `status.${w.status}`,
                      WORK_ORDER_STATUS_LABELS[w.status],
                    )}
                    tone={statusTone(w.status)}
                    className="shrink-0"
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title={
                isAr
                  ? "لا توجد زيارات صيانة مسجلة"
                  : "No service visits recorded"
              }
              description={
                isAr
                  ? "ستظهر تقارير الصيانة الوقائية والتصحيحية هنا."
                  : "Preventive and corrective maintenance reports will appear here."
              }
            />
          )}
        </Card>
      </div>
    </div>
  );
}
