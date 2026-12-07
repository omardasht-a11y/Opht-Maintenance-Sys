import Link from "next/link";
import { and, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileSpreadsheet,
  Filter,
  Gauge,
  LifeBuoy,
  Wrench,
  CalendarClock,
} from "lucide-react";
import { db } from "@/db";
import {
  calibrationRecords,
  clients,
  deviceModels,
  devices,
  pmPlans,
  pmSchedules,
  pmTemplates,
  sites,
  tickets,
  workOrders,
} from "@/db/schema";
import { requireStaffUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { todayIso } from "@/lib/pm";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { buttonSecondaryClass } from "@/lib/form-state";

type CalendarItem = {
  id: string;
  date: string; // YYYY-MM-DD
  kind: "ticket" | "work_order" | "pm" | "calibration";
  title: string;
  subtitle: string;
  status: string;
  href: string;
};

function parseMonthParam(raw: string | undefined, fallbackIso: string) {
  if (raw && /^\d{4}-\d{2}$/.test(raw)) {
    const [y, m] = raw.split("-").map(Number);
    if (y >= 2020 && y <= 2100 && m >= 1 && m <= 12) {
      return { year: y, month: m };
    }
  }
  return {
    year: Number(fallbackIso.slice(0, 4)),
    month: Number(fallbackIso.slice(5, 7)),
  };
}

function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function addDaysIso(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function isIsoDate(v: string | undefined): v is string {
  return Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string;
    type?: string;
    range?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const [
    ,
    {
      month: rawMonth,
      type: typeFilter,
      range: rawRange,
      from: rawFrom,
      to: rawTo,
    },
    { locale, tr },
  ] = await Promise.all([requireStaffUser(), searchParams, getI18n()]);
  const isAr = locale === "ar";
  const today = todayIso();
  const { year, month } = parseMonthParam(rawMonth, today);

  const monthStr = `${year}-${String(month).padStart(2, "0")}`;
  const firstDayDate = new Date(Date.UTC(year, month - 1, 1));
  const lastDayDate = new Date(Date.UTC(year, month, 0));
  const daysInMonth = lastDayDate.getUTCDate();
  const startWeekday = firstDayDate.getUTCDay();
  const monthStartIso = `${monthStr}-01`;
  const monthEndIso = `${monthStr}-${String(daysInMonth).padStart(2, "0")}`;
  const monthStartTs = new Date(`${monthStartIso}T00:00:00Z`);
  const monthEndTs = new Date(`${monthEndIso}T23:59:59Z`);

  // Resolve bottom Work Table period: today | week | month | custom
  let activeRange: "today" | "week" | "month" | "custom" = "today";
  let periodFrom = today;
  let periodTo = today;

  if (isIsoDate(rawFrom) && isIsoDate(rawTo) && rawFrom <= rawTo) {
    activeRange = "custom";
    periodFrom = rawFrom;
    periodTo = rawTo;
  } else if (rawRange === "week") {
    activeRange = "week";
    periodFrom = today;
    periodTo = addDaysIso(today, 6);
  } else if (rawRange === "month") {
    activeRange = "month";
    periodFrom = monthStartIso;
    periodTo = monthEndIso;
  }

  const periodStartTs = new Date(`${periodFrom}T00:00:00Z`);
  const periodEndTs = new Date(`${periodTo}T23:59:59Z`);

  const [
    monthTickets,
    monthWos,
    monthPms,
    monthCals,
    todayOpenTickets,
    todayOpenWos,
    overdueOrTodayPms,
    periodTickets,
    periodWos,
    periodPms,
    periodCals,
  ] = await Promise.all([
    db
      .select({
        id: tickets.id,
        number: tickets.number,
        title: tickets.title,
        status: tickets.status,
        createdAt: tickets.createdAt,
        clientName: clients.name,
      })
      .from(tickets)
      .innerJoin(clients, eq(tickets.clientId, clients.id))
      .where(
        and(gte(tickets.createdAt, monthStartTs), lte(tickets.createdAt, monthEndTs)),
      )
      .orderBy(desc(tickets.createdAt)),
    db
      .select({
        id: workOrders.id,
        number: workOrders.number,
        status: workOrders.status,
        openedAt: workOrders.openedAt,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        clientName: clients.name,
      })
      .from(workOrders)
      .innerJoin(devices, eq(workOrders.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(
        and(
          gte(workOrders.openedAt, monthStartTs),
          lte(workOrders.openedAt, monthEndTs),
        ),
      )
      .orderBy(desc(workOrders.openedAt)),
    db
      .select({
        id: pmSchedules.id,
        dueDate: pmSchedules.dueDate,
        templateName: pmTemplates.name,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        clientName: clients.name,
      })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
      .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(
        and(
          gte(pmSchedules.dueDate, monthStartIso),
          lte(pmSchedules.dueDate, monthEndIso),
        ),
      ),
    db
      .select({
        id: calibrationRecords.id,
        nextDueDate: calibrationRecords.nextDueDate,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serialNumber: devices.serialNumber,
      })
      .from(calibrationRecords)
      .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .where(
        and(
          gte(calibrationRecords.nextDueDate, monthStartIso),
          lte(calibrationRecords.nextDueDate, monthEndIso),
        ),
      ),
    db
      .select({
        id: tickets.id,
        number: tickets.number,
        title: tickets.title,
        status: tickets.status,
        priority: tickets.priority,
        clientName: clients.name,
      })
      .from(tickets)
      .innerJoin(clients, eq(tickets.clientId, clients.id))
      .where(inArray(tickets.status, ["open", "in_progress"]))
      .orderBy(desc(tickets.createdAt))
      .limit(8),
    db
      .select({
        id: workOrders.id,
        number: workOrders.number,
        status: workOrders.status,
        priority: workOrders.priority,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        clientName: clients.name,
      })
      .from(workOrders)
      .innerJoin(devices, eq(workOrders.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(
        inArray(workOrders.status, [
          "open",
          "assigned",
          "in_progress",
          "awaiting_parts",
        ]),
      )
      .orderBy(desc(workOrders.openedAt))
      .limit(8),
    db
      .select({
        id: pmSchedules.id,
        dueDate: pmSchedules.dueDate,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        clientName: clients.name,
      })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(
        and(
          isNull(pmSchedules.completedAt),
          lte(pmSchedules.dueDate, today),
          eq(pmPlans.active, true),
        ),
      )
      .limit(8),
    // Period table queries
    db
      .select({
        id: tickets.id,
        number: tickets.number,
        title: tickets.title,
        status: tickets.status,
        createdAt: tickets.createdAt,
        clientName: clients.name,
      })
      .from(tickets)
      .innerJoin(clients, eq(tickets.clientId, clients.id))
      .where(
        and(gte(tickets.createdAt, periodStartTs), lte(tickets.createdAt, periodEndTs)),
      )
      .orderBy(desc(tickets.createdAt))
      .limit(200),
    db
      .select({
        id: workOrders.id,
        number: workOrders.number,
        status: workOrders.status,
        openedAt: workOrders.openedAt,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        clientName: clients.name,
        siteName: sites.name,
      })
      .from(workOrders)
      .innerJoin(devices, eq(workOrders.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(
        and(
          gte(workOrders.openedAt, periodStartTs),
          lte(workOrders.openedAt, periodEndTs),
        ),
      )
      .orderBy(desc(workOrders.openedAt))
      .limit(200),
    db
      .select({
        id: pmSchedules.id,
        dueDate: pmSchedules.dueDate,
        templateName: pmTemplates.name,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        clientName: clients.name,
        siteName: sites.name,
      })
      .from(pmSchedules)
      .innerJoin(pmPlans, eq(pmSchedules.planId, pmPlans.id))
      .innerJoin(pmTemplates, eq(pmPlans.templateId, pmTemplates.id))
      .innerJoin(devices, eq(pmSchedules.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(
        and(
          gte(pmSchedules.dueDate, periodFrom),
          lte(pmSchedules.dueDate, periodTo),
        ),
      )
      .limit(200),
    db
      .select({
        id: calibrationRecords.id,
        nextDueDate: calibrationRecords.nextDueDate,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serialNumber: devices.serialNumber,
        clientName: clients.name,
      })
      .from(calibrationRecords)
      .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(
        and(
          gte(calibrationRecords.nextDueDate, periodFrom),
          lte(calibrationRecords.nextDueDate, periodTo),
        ),
      )
      .limit(200),
  ]);

  const allItems: CalendarItem[] = [
    ...monthTickets.map((tk) => ({
      id: `tk-${tk.id}`,
      date: tk.createdAt.toISOString().slice(0, 10),
      kind: "ticket" as const,
      title: `${tk.number} · ${tk.title}`,
      subtitle: tk.clientName,
      status: tk.status,
      href: `/tickets/${tk.id}`,
    })),
    ...monthWos.map((w) => ({
      id: `wo-${w.id}`,
      date: w.openedAt.toISOString().slice(0, 10),
      kind: "work_order" as const,
      title: `${w.number} · ${w.manufacturer} ${w.model}`,
      subtitle: w.clientName,
      status: w.status,
      href: `/work-orders/${w.id}`,
    })),
    ...monthPms.map((p) => ({
      id: `pm-${p.id}`,
      date: p.dueDate,
      kind: "pm" as const,
      title: `PM · ${p.manufacturer} ${p.model}`,
      subtitle: `${p.clientName} (${p.templateName})`,
      status: p.dueDate < today ? "overdue" : "due",
      href: "/pm",
    })),
    ...monthCals
      .filter((c) => c.nextDueDate)
      .map((c) => ({
        id: `cal-${c.id}`,
        date: c.nextDueDate!,
        kind: "calibration" as const,
        title: `CAL · ${c.manufacturer} ${c.model}`,
        subtitle: `S/N ${c.serialNumber}`,
        status: c.nextDueDate! < today ? "overdue" : "due",
        href: "/calibrations",
      })),
  ];

  const periodItemsAll: CalendarItem[] = [
    ...periodTickets.map((tk) => ({
      id: `ptk-${tk.id}`,
      date: tk.createdAt.toISOString().slice(0, 10),
      kind: "ticket" as const,
      title: `${tk.number} — ${tk.title}`,
      subtitle: tk.clientName,
      status: tk.status,
      href: `/tickets/${tk.id}`,
    })),
    ...periodWos.map((w) => ({
      id: `pwo-${w.id}`,
      date: w.openedAt.toISOString().slice(0, 10),
      kind: "work_order" as const,
      title: `${w.number} — ${w.manufacturer} ${w.model}`,
      subtitle: `${w.clientName} · ${w.siteName}`,
      status: w.status,
      href: `/work-orders/${w.id}`,
    })),
    ...periodPms.map((p) => ({
      id: `ppm-${p.id}`,
      date: p.dueDate,
      kind: "pm" as const,
      title: `${p.manufacturer} ${p.model} (${p.templateName})`,
      subtitle: `${p.clientName} · ${p.siteName}`,
      status: p.dueDate < today ? "overdue" : "due",
      href: "/pm",
    })),
    ...periodCals
      .filter((c) => c.nextDueDate)
      .map((c) => ({
        id: `pcal-${c.id}`,
        date: c.nextDueDate!,
        kind: "calibration" as const,
        title: `${c.manufacturer} ${c.model} (S/N ${c.serialNumber})`,
        subtitle: c.clientName,
        status: c.nextDueDate! < today ? "overdue" : "due",
        href: "/calibrations",
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const validType =
    typeFilter && ["ticket", "work_order", "pm", "calibration"].includes(typeFilter)
      ? typeFilter
      : "";

  const filteredItems = validType
    ? allItems.filter((i) => i.kind === validType)
    : allItems;

  const periodRows = validType
    ? periodItemsAll.filter((i) => i.kind === validType)
    : periodItemsAll;

  const byDate = new Map<string, CalendarItem[]>();
  for (const item of filteredItems) {
    const list = byDate.get(item.date) ?? [];
    list.push(item);
    byDate.set(item.date, list);
  }

  const prevMonth = shiftMonth(year, month, -1);
  const nextMonth = shiftMonth(year, month, 1);
  const monthLabel = new Intl.DateTimeFormat(isAr ? "ar-EG" : "en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(firstDayDate);

  const weekdays = isAr
    ? ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const pillColor: Record<CalendarItem["kind"], string> = {
    ticket: "bg-sky-50 text-sky-800 border-sky-200",
    work_order: "bg-amber-50 text-amber-800 border-amber-200",
    pm: "bg-teal-50 text-teal-800 border-teal-200",
    calibration: "bg-emerald-50 text-emerald-800 border-emerald-200",
  };

  const kindLabel: Record<CalendarItem["kind"], string> = {
    ticket: isAr ? "تذكرة" : "Ticket",
    work_order: isAr ? "أمر عمل" : "Work order",
    pm: isAr ? "صيانة وقائية" : "PM",
    calibration: isAr ? "معايرة" : "Calibration",
  };

  const kindTone: Record<CalendarItem["kind"], "info" | "warning" | "teal" | "success"> = {
    ticket: "info",
    work_order: "warning",
    pm: "teal",
    calibration: "success",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isAr ? "تقويم التذاكر والعمل اليومي" : "Operations & Tickets Calendar"}
        description={
          isAr
            ? `متابعة عمل اليوم (${today})، تذاكر العملاء، أوامر العمل، الصيانة الوقائية، ومواعيد المعايرة.`
            : `Track today's work (${today}), client tickets, work orders, preventive maintenance, and due calibrations.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/api/reports/dispatch?from=${periodFrom}&to=${periodTo}&format=pdf`}
              target="_blank"
              className={buttonSecondaryClass}
            >
              <FileText className="h-4 w-4 text-[#0F766E]" />
              {isAr ? "تقرير الفترة (PDF)" : "Export Period PDF"}
            </Link>
          </div>
        }
      />

      {/* Today's Active Queue */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader
            title={
              isAr
                ? `تذاكر العملاء المفتوحة (${todayOpenTickets.length})`
                : `Active client tickets (${todayOpenTickets.length})`
            }
            action={
              <Link
                href="/tickets"
                className="text-xs font-medium text-[#0F766E] hover:underline"
              >
                {isAr ? "الكل" : "All"}
              </Link>
            }
          />
          {todayOpenTickets.length === 0 ? (
            <p className="px-5 py-5 text-xs text-slate-500">
              {isAr ? "لا توجد تذاكر مفتوحة اليوم." : "No open tickets right now."}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {todayOpenTickets.map((tk) => (
                <li
                  key={tk.id}
                  className="flex items-center justify-between gap-2 px-5 py-2.5"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/tickets/${tk.id}`}
                      className="block truncate font-medium text-slate-900 hover:text-[#0F766E]"
                    >
                      <span className="me-1.5 font-mono text-slate-500">
                        {tk.number}
                      </span>
                      {tk.title}
                    </Link>
                    <p className="truncate text-[11px] text-slate-500">
                      {tk.clientName}
                    </p>
                  </div>
                  <StatusBadge
                    label={tk.priority}
                    tone={statusTone(tk.priority)}
                    dot={false}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title={
              isAr
                ? `أوامر العمل الجارية (${todayOpenWos.length})`
                : `Active work orders (${todayOpenWos.length})`
            }
            action={
              <Link
                href="/work-orders"
                className="text-xs font-medium text-[#0F766E] hover:underline"
              >
                {isAr ? "الكل" : "All"}
              </Link>
            }
          />
          {todayOpenWos.length === 0 ? (
            <p className="px-5 py-5 text-xs text-slate-500">
              {isAr ? "لا توجد أوامر عمل مفتوحة." : "No open work orders."}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {todayOpenWos.map((w) => (
                <li
                  key={w.id}
                  className="flex items-center justify-between gap-2 px-5 py-2.5"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/work-orders/${w.id}`}
                      className="block truncate font-medium text-slate-900 hover:text-[#0F766E]"
                    >
                      <span className="me-1.5 font-mono text-slate-500">
                        {w.number}
                      </span>
                      {w.manufacturer} {w.model}
                    </Link>
                    <p className="truncate text-[11px] text-slate-500">
                      {w.clientName}
                    </p>
                  </div>
                  <StatusBadge
                    label={w.status.replace("_", " ")}
                    tone={statusTone(w.status)}
                    dot={false}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title={
              isAr
                ? `صيانة وقائية مستحقة اليوم/متأخرة (${overdueOrTodayPms.length})`
                : `PM due today / overdue (${overdueOrTodayPms.length})`
            }
            action={
              <Link
                href="/pm"
                className="text-xs font-medium text-[#0F766E] hover:underline"
              >
                {isAr ? "الكل" : "All"}
              </Link>
            }
          />
          {overdueOrTodayPms.length === 0 ? (
            <p className="px-5 py-5 text-xs text-slate-500">
              {isAr
                ? "لا توجد مواعيد صيانة وقائية متأخرة."
                : "No overdue or due PMs today."}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {overdueOrTodayPms.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-5 py-2.5"
                >
                  <div className="min-w-0">
                    <Link
                      href="/pm"
                      className="block truncate font-medium text-slate-900 hover:text-[#0F766E]"
                    >
                      {p.manufacturer} {p.model}
                    </Link>
                    <p className="truncate text-[11px] text-slate-500">
                      {p.clientName}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-rose-600">
                    {p.dueDate}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Monthly Calendar Grid */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Link
              href={`/calendar?month=${prevMonth}${validType ? `&type=${validType}` : ""}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            </Link>
            <h2 className="min-w-[160px] text-center text-sm font-semibold text-slate-900">
              <CalendarIcon className="me-1.5 inline h-4 w-4 text-[#0F766E]" />
              {monthLabel}
            </h2>
            <Link
              href={`/calendar?month=${nextMonth}${validType ? `&type=${validType}` : ""}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
            <Link
              href="/calendar"
              className="ms-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              {isAr ? "اليوم" : "Today"}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {[
              { id: "", label: isAr ? "الكل" : "All", icon: null },
              { id: "ticket", label: isAr ? "التذاكر" : "Tickets", icon: LifeBuoy },
              { id: "work_order", label: isAr ? "أوامر العمل" : "Work orders", icon: Wrench },
              { id: "pm", label: isAr ? "صيانة وقائية" : "PM", icon: CalendarClock },
              { id: "calibration", label: isAr ? "المعايرات" : "Calibrations", icon: Gauge },
            ].map((f) => {
              const active = validType === f.id;
              const Icon = f.icon;
              return (
                <Link
                  key={f.id || "all"}
                  href={`/calendar?month=${monthStr}&range=${activeRange}${f.id ? `&type=${f.id}` : ""}`}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition ${
                    active
                      ? "bg-[#0B2545] text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {Icon && <Icon className="h-3.5 w-3.5" />}
                  {f.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 text-center text-xs font-semibold text-slate-500">
              {weekdays.map((day) => (
                <div key={day} className="px-2 py-2.5">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 rtl:divide-x-reverse">
              {Array.from({ length: startWeekday }).map((_, idx) => (
                <div
                  key={`pad-${idx}`}
                  className="min-h-[108px] bg-slate-50/60 p-2 dark:bg-[#0B1526]"
                />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const iso = `${monthStr}-${String(dayNum).padStart(2, "0")}`;
                const dayItems = byDate.get(iso) ?? [];
                const isToday = iso === today;

                return (
                  <div
                    key={iso}
                    className={`min-h-[108px] p-2 ${
                      isToday
                        ? "bg-teal-50/50 ring-1 ring-inset ring-teal-500/40 dark:bg-teal-950/35"
                        : ""
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-semibold ${
                          isToday ? "bg-[#0F766E] text-white" : "text-slate-700"
                        }`}
                      >
                        {dayNum}
                      </span>
                      {dayItems.length > 0 && (
                        <span className="font-mono text-[10px] text-slate-400">
                          {dayItems.length}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {dayItems.slice(0, 3).map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          title={`${item.title} — ${item.subtitle}`}
                          className={`block truncate rounded border px-1.5 py-0.5 text-[11px] font-medium transition hover:opacity-80 ${pillColor[item.kind]}`}
                        >
                          {item.title}
                        </Link>
                      ))}
                      {dayItems.length > 3 && (
                        <span className="block px-1 text-[10px] text-slate-400">
                          +{dayItems.length - 3} {isAr ? "أخرى" : "more"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {/* Period Work Schedule Table (Today / Week / Month / Custom Range) */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {isAr
                ? `جدول العمل للفترة (${periodFrom} → ${periodTo})`
                : `Work schedule (${periodFrom} → ${periodTo})`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isAr
                ? `${periodRows.length} مهمة مجدولة أو مفتوحة خلال الفترة المختارة.`
                : `${periodRows.length} scheduled or logged items in the selected period.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick period presets */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              {[
                { key: "today", label: isAr ? "اليوم" : "Today" },
                { key: "week", label: isAr ? "أسبوع" : "This week" },
                { key: "month", label: isAr ? "شهر" : "This month" },
              ].map((preset) => (
                <Link
                  key={preset.key}
                  href={`/calendar?month=${monthStr}&range=${preset.key}${validType ? `&type=${validType}` : ""}`}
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

            <Link
              href={`/api/reports/dispatch?from=${periodFrom}&to=${periodTo}&format=pdf`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#13315C]"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </Link>
            <Link
              href={`/api/reports/dispatch?from=${periodFrom}&to=${periodTo}&format=csv`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E]" />
              CSV
            </Link>
          </div>
        </div>

        {/* Custom Date Range Selector */}
        <form
          action="/calendar"
          className="flex flex-wrap items-end gap-3 border-b border-slate-100 bg-slate-50/50 px-5 py-3 dark:bg-[#0B1526]"
        >
          <input type="hidden" name="month" value={monthStr} />
          {validType && <input type="hidden" name="type" value={validType} />}
          <div>
            <label
              htmlFor="from"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              {isAr ? "من تاريخ" : "From date"}
            </label>
            <input
              id="from"
              name="from"
              type="date"
              defaultValue={periodFrom}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="to"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              {isAr ? "إلى تاريخ" : "To date"}
            </label>
            <input
              id="to"
              name="to"
              type="date"
              defaultValue={periodTo}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Filter className="h-3.5 w-3.5" />
            {tr("Apply")}
          </button>
        </form>

        {/* Unified Period Work Table */}
        {periodRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">
                    {isAr ? "التاريخ" : "Date"}
                  </th>
                  <th className="px-5 py-3 text-start">{tr("Type")}</th>
                  <th className="px-5 py-3 text-start">
                    {isAr ? "المهمة / الجهاز" : "Item / Equipment"}
                  </th>
                  <th className="px-5 py-3 text-start">{tr("Client / site")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodRows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-700">
                      {row.date}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <StatusBadge
                        label={kindLabel[row.kind]}
                        tone={kindTone[row.kind]}
                        dot={false}
                      />
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {row.title}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{row.subtitle}</td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <StatusBadge
                        label={row.status.replace("_", " ")}
                        tone={statusTone(row.status)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-end">
                      <Link
                        href={row.href}
                        className="text-xs font-medium text-[#0F766E] hover:underline"
                      >
                        {tr("Open")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            {isAr
              ? "لا توجد مهام مسجلة خلال هذه الفترة. جرّب اختيار أسبوع أو شهر أو نطاق تاريخ آخر."
              : "No work items found in this period. Try selecting This week, This month, or a custom date range."}
          </div>
        )}
      </Card>
    </div>
  );
}
