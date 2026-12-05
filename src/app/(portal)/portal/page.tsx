import Link from "next/link";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { devices, sites, tickets, workOrders } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { TICKET_STATUS_LABELS } from "@/lib/tickets";
import { buttonClass } from "@/lib/form-state";

export default async function PortalHomePage() {
  const user = await requirePortalUser();

  const [{ deviceCount }] = await db
    .select({ deviceCount: count() })
    .from(devices)
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(sites.clientId, user.clientId));

  const deviceIds = (
    await db
      .select({ id: devices.id })
      .from(devices)
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .where(eq(sites.clientId, user.clientId))
  ).map((d) => d.id);

  const [{ openTickets }] = await db
    .select({ openTickets: count() })
    .from(tickets)
    .where(
      and(
        eq(tickets.clientId, user.clientId),
        inArray(tickets.status, ["open", "in_progress"]),
      ),
    );

  const recentTickets = await db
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
    .limit(5);

  const recentWorkOrders =
    deviceIds.length > 0
      ? await db
          .select({
            id: workOrders.id,
            number: workOrders.number,
            faultReport: workOrders.faultReport,
            status: workOrders.status,
            openedAt: workOrders.openedAt,
          })
          .from(workOrders)
          .where(inArray(workOrders.deviceId, deviceIds))
          .orderBy(desc(workOrders.openedAt))
          .limit(5)
      : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Overview</h1>
        <Link href="/portal/tickets/new" className={buttonClass}>
          New maintenance ticket
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-xs text-gray-500">Your devices</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">{deviceCount}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-xs text-gray-500">Open tickets</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">{openTickets}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <p className="text-xs text-gray-500">Recent work orders</p>
          <p className="mt-1 text-2xl font-semibold text-gray-900">
            {recentWorkOrders.length}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-medium text-gray-900">Recent tickets</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {recentTickets.map((t) => (
              <li key={t.id} className="flex items-center justify-between">
                <Link
                  href={`/portal/tickets/${t.id}`}
                  className="underline hover:text-gray-600"
                >
                  {t.number} — {t.title}
                </Link>
                <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                  {TICKET_STATUS_LABELS[t.status]}
                </span>
              </li>
            ))}
            {recentTickets.length === 0 && (
              <li className="text-gray-500">No tickets yet.</li>
            )}
          </ul>
        </section>

        <section className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-medium text-gray-900">Recent work orders</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {recentWorkOrders.map((w) => (
              <li key={w.id} className="flex items-center justify-between">
                <Link
                  href={`/portal/work-orders/${w.id}`}
                  className="underline hover:text-gray-600"
                >
                  {w.number}
                </Link>
                <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                  {w.status.replace("_", " ")}
                </span>
              </li>
            ))}
            {recentWorkOrders.length === 0 && (
              <li className="text-gray-500">No work orders yet.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
