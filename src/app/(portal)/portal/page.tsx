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
import { TICKET_STATUS_LABELS } from "@/lib/tickets";
import { WORK_ORDER_STATUS_LABELS } from "@/lib/work-orders";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { buttonClass } from "@/lib/form-state";

export default async function PortalHomePage() {
  const user = await requirePortalUser();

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
        title="Service Portal Overview"
        description={`Welcome, ${user.name}. Track your clinic's ophthalmic equipment, support tickets, and service reports.`}
        actions={
          <Link href="/portal/tickets/new" className={buttonClass}>
            <Plus className="h-4 w-4" />
            Report device issue
          </Link>
        }
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Registered devices"
          value={deviceCount}
          sublabel="Active equipment at your sites"
          href="/portal/devices"
          icon={<Microscope className="h-4 w-4" />}
          tone="default"
        />
        <StatCard
          label="Open support tickets"
          value={openTickets}
          sublabel="Currently in review or service"
          href="/portal/tickets"
          icon={<LifeBuoy className="h-4 w-4" />}
          tone={openTickets > 0 ? "teal" : "default"}
        />
        <StatCard
          label="Recent work orders"
          value={recentWorkOrders.length}
          sublabel="Latest engineering visits"
          href="/portal/work-orders"
          icon={<Wrench className="h-4 w-4" />}
          tone="default"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent support tickets"
            action={
              <Link
                href="/portal/tickets"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#0B2545]"
              >
                All tickets
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            }
          />
          {recentTickets.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {recentTickets.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/portal/tickets/${t.id}`}
                      className="block truncate text-sm font-medium text-slate-900 hover:text-[#0F766E]"
                    >
                      <span className="me-2 font-mono text-xs text-slate-500">
                        {t.number}
                      </span>
                      {t.title}
                    </Link>
                    <p className="mt-0.5 font-mono text-xs text-slate-400">
                      {t.createdAt.toISOString().slice(0, 10)}
                    </p>
                  </div>
                  <StatusBadge
                    label={TICKET_STATUS_LABELS[t.status]}
                    tone={statusTone(t.status)}
                    className="shrink-0"
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<LifeBuoy className="h-5 w-5" />}
              title="No support tickets yet"
              description="Submit a ticket anytime an ophthalmic instrument needs inspection or repair."
              action={
                <Link href="/portal/tickets/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  Report device issue
                </Link>
              }
            />
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent service history"
            action={
              <Link
                href="/portal/work-orders"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#0B2545]"
              >
                All work orders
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
                    label={WORK_ORDER_STATUS_LABELS[w.status]}
                    tone={statusTone(w.status)}
                    className="shrink-0"
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="No service visits recorded"
              description="Preventive and corrective maintenance reports will appear here."
            />
          )}
        </Card>
      </div>
    </div>
  );
}
