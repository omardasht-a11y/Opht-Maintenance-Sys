import Link from "next/link";
import { and, count, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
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

function Kpi({
  label,
  value,
  href,
  tone = "default",
}: {
  label: string;
  value: number | string;
  href: string;
  tone?: "default" | "warn" | "danger";
}) {
  const toneClass =
    tone === "danger"
      ? "border-red-200 bg-red-50"
      : tone === "warn"
        ? "border-amber-200 bg-amber-50"
        : "border-gray-200 bg-white";
  return (
    <Link
      href={href}
      className={`block rounded-lg border p-4 transition hover:shadow-sm ${toneClass}`}
    >
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-gray-900">{value}</div>
    </Link>
  );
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
    // Latest calibration per in-service device (DISTINCT ON).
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
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-600">
          Welcome back, {user.name}. Operational overview for {today}.
        </p>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Kpi label="Open work orders" value={openWo.n} href="/work-orders" />
        <Kpi
          label="High / urgent open"
          value={urgentWo.n}
          href="/work-orders?priority=urgent"
          tone={urgentWo.n > 0 ? "danger" : "default"}
        />
        <Kpi
          label="Assigned to me"
          value={myWo.n}
          href={`/work-orders?technician=${user.id}`}
        />
        <Kpi
          label="PM due / overdue (no WO)"
          value={overduePm.n}
          href="/pm"
          tone={overduePm.n > 0 ? "warn" : "default"}
        />
        <Kpi
          label="Calibrations due ≤ 30 days"
          value={calibrationsDue}
          href="/calibrations"
          tone={calibrationsDue > 0 ? "warn" : "default"}
        />
        <Kpi
          label="Reference standards expiring ≤ 30 days"
          value={expiringStandards.n}
          href="/reference-standards"
          tone={expiringStandards.n > 0 ? "warn" : "default"}
        />
        <Kpi
          label="Parts at/below minimum"
          value={lowStock}
          href="/parts"
          tone={lowStock > 0 ? "warn" : "default"}
        />
        <Kpi label="Open portal tickets" value={openTickets.n} href="/tickets" />
        {showBilling && (
          <>
            <Kpi
              label="Unpaid invoices"
              value={`${unpaidRow.n} · ${Number(unpaidRow.total).toFixed(2)} USD`}
              href="/invoices"
            />
            <Kpi
              label="Overdue invoices"
              value={unpaidRow.overdue}
              href="/invoices"
              tone={unpaidRow.overdue > 0 ? "danger" : "default"}
            />
          </>
        )}
        {showAdmin && (
          <Kpi
            label="Portal users awaiting approval"
            value={pendingPortal.n}
            href="/portal-users"
            tone={pendingPortal.n > 0 ? "warn" : "default"}
          />
        )}
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-900">
            Open work orders by priority
          </h2>
          <Link href="/work-orders" className="text-xs text-gray-600 underline">
            View all
          </Link>
        </div>
        <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                <th className="px-4 py-3 font-medium">Number</th>
                <th className="px-4 py-3 font-medium">Device</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Technician</th>
                <th className="px-4 py-3 font-medium">Opened</th>
              </tr>
            </thead>
            <tbody>
              {recentWo.map((wo) => (
                <tr key={wo.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/work-orders/${wo.id}`} className="underline">
                      {wo.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {wo.manufacturer} {wo.model}{" "}
                    <span className="text-xs text-gray-400">
                      S/N {wo.serialNumber}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {WORK_ORDER_PRIORITY_LABELS[wo.priority]}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {WORK_ORDER_STATUS_LABELS[wo.status]}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {wo.technician ?? "Unassigned"}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {wo.openedAt.toISOString().slice(0, 10)}
                  </td>
                </tr>
              ))}
              {recentWo.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    No open work orders. 🎉
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

