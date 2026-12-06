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
  const user = await requireStaffUser();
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
  ]);

  const lowStock = lowStockRows.filter((p) => p.onHand <= p.minStock).length;
  const calibrationsDue = latestCalibrations.filter(
    (c) => c.nextDueDate !== null && c.nextDueDate <= in30,
  ).length;
  const unpaidRow = unpaid[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clinical Operations"
        description={`Welcome back, ${user.name}. Live service, calibration, and inventory overview for ${today}.`}
        actions={
          <>
            {can(user.role, "devices:write") && (
              <Link href="/calibrations/new" className={buttonSecondaryClass}>
                <Gauge className="h-4 w-4 text-[#0F766E]" />
                Record calibration
              </Link>
            )}
            {can(user.role, "devices:write") && (
              <Link href="/work-orders/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                New work order
              </Link>
            )}
          </>
        }
      />

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open work orders"
          value={openWo.n}
          sublabel="Active corrective & preventive jobs"
          href="/work-orders"
          icon={<Wrench className="h-4 w-4" />}
          tone="default"
        />
        <StatCard
          label="High / urgent priority"
          value={urgentWo.n}
          sublabel="Requires immediate clinical attention"
          href="/work-orders?priority=urgent"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={urgentWo.n > 0 ? "danger" : "default"}
        />
        <StatCard
          label="Assigned to me"
          value={myWo.n}
          sublabel="Your active field queue"
          href={`/work-orders?technician=${user.id}`}
          icon={<UserCheck className="h-4 w-4" />}
          tone="teal"
        />
        <StatCard
          label="PM due / overdue"
          value={overduePm.n}
          sublabel="Scheduled occurrences awaiting WO"
          href="/pm"
          icon={<CalendarClock className="h-4 w-4" />}
          tone={overduePm.n > 0 ? "warn" : "default"}
        />
      </section>

      {/* Secondary Compliance, Inventory & Billing Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Calibrations due ≤ 30 days"
          value={calibrationsDue}
          sublabel="In-service ophthalmic devices"
          href="/calibrations"
          icon={<Gauge className="h-4 w-4" />}
          tone={calibrationsDue > 0 ? "warn" : "teal"}
        />
        <StatCard
          label="Standards expiring ≤ 30 days"
          value={expiringStandards.n}
          sublabel="Reference instrument certificates"
          href="/reference-standards"
          icon={<Award className="h-4 w-4" />}
          tone={expiringStandards.n > 0 ? "warn" : "default"}
        />
        <StatCard
          label="Parts at / below minimum"
          value={lowStock}
          sublabel="Reorder point alerts"
          href="/parts"
          icon={<Package className="h-4 w-4" />}
          tone={lowStock > 0 ? "warn" : "default"}
        />
        <StatCard
          label="Open portal tickets"
          value={openTickets.n}
          sublabel="Clinic-reported equipment issues"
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
                label="Unpaid invoices"
                value={`${Number(unpaidRow.total).toFixed(2)} USD`}
                sublabel={`${unpaidRow.n} issued invoice${unpaidRow.n === 1 ? "" : "s"}`}
                href="/invoices"
                icon={<Receipt className="h-4 w-4" />}
                tone="default"
              />
              <StatCard
                label="Overdue invoices"
                value={unpaidRow.overdue}
                sublabel="Past due date"
                href="/invoices"
                icon={<Clock className="h-4 w-4" />}
                tone={unpaidRow.overdue > 0 ? "danger" : "default"}
              />
            </>
          )}
          {showAdmin && (
            <StatCard
              label="Portal users awaiting approval"
              value={pendingPortal.n}
              sublabel="Pending client self-registrations"
              href="/portal-users"
              icon={<ShieldAlert className="h-4 w-4" />}
              tone={pendingPortal.n > 0 ? "warn" : "default"}
            />
          )}
        </section>
      )}

      {/* Prioritized Work Orders Queue */}
      <Card>
        <CardHeader
          title="Priority work order queue"
          description="Open corrective and preventive work orders sorted by urgency."
          action={
            <Link
              href="/work-orders"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#0B2545]"
            >
              View all work orders
              <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
            </Link>
          }
        />
        {recentWo.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-start text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">Work order</th>
                  <th className="px-5 py-3 text-start">Ophthalmic device</th>
                  <th className="px-5 py-3 text-start">Priority</th>
                  <th className="px-5 py-3 text-start">Status</th>
                  <th className="px-5 py-3 text-start">Assigned engineer</th>
                  <th className="px-5 py-3 text-start">Opened</th>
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
                        label={WORK_ORDER_PRIORITY_LABELS[wo.priority]}
                        tone={statusTone(wo.priority)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={WORK_ORDER_STATUS_LABELS[wo.status]}
                        tone={statusTone(wo.status)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">
                      {wo.technician ?? (
                        <span className="text-slate-400">Unassigned</span>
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
            title="All caught up"
            description="There are no open work orders in the queue right now."
            action={
              can(user.role, "devices:write") ? (
                <Link href="/work-orders/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  Create work order
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
