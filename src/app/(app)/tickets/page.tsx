import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, tickets, users } from "@/db/schema";
import { requireStaffUser } from "@/lib/session";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";
import { buttonClass } from "@/lib/form-state";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

const STATUS_STYLES: Record<string, string> = {
  open: "bg-blue-50 text-blue-700",
  in_progress: "bg-amber-50 text-amber-700",
  resolved: "bg-green-50 text-green-700",
  closed: "bg-gray-100 text-gray-700",
};

const PRIORITY_STYLES: Record<string, string> = {
  low: "bg-gray-100 text-gray-600",
  normal: "bg-gray-100 text-gray-700",
  high: "bg-orange-50 text-orange-700",
  urgent: "bg-red-50 text-red-700",
};

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireStaffUser();
  const { page: rawPage } = await searchParams;
  const page = parsePage(rawPage);

  const fetched = await db
    .select({
      id: tickets.id,
      number: tickets.number,
      title: tickets.title,
      status: tickets.status,
      priority: tickets.priority,
      workOrderId: tickets.workOrderId,
      createdAt: tickets.createdAt,
      clientName: clients.name,
      reporterName: users.name,
    })
    .from(tickets)
    .innerJoin(clients, eq(tickets.clientId, clients.id))
    .innerJoin(users, eq(tickets.clientUserId, users.id))
    .orderBy(desc(tickets.createdAt))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  return (
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Tickets</h1>
      <p className="mt-1 text-sm text-gray-600">
        Maintenance tickets submitted through the client portal. Convert a
        ticket into a work order to schedule the repair; the work order
        resolution and closure are mirrored back onto the ticket.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">Reported by</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Work order</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-gray-100 last:border-0"
              >
                <td className="px-4 py-3 font-medium text-gray-900">
                  <Link
                    href={`/tickets/${row.id}`}
                    className="underline hover:text-gray-600"
                  >
                    {row.number}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.title}</td>
                <td className="px-4 py-3 text-gray-600">{row.clientName}</td>
                <td className="px-4 py-3 text-gray-600">{row.reporterName}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${PRIORITY_STYLES[row.priority] ?? "bg-gray-100 text-gray-700"}`}
                  >
                    {TICKET_PRIORITY_LABELS[row.priority] ?? row.priority}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[row.status] ?? "bg-gray-100 text-gray-700"}`}
                  >
                    {TICKET_STATUS_LABELS[row.status]}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.workOrderId ? (
                    <Link
                      href={`/work-orders/${row.workOrderId}`}
                      className="underline hover:text-gray-600"
                    >
                      View
                    </Link>
                  ) : (
                    <span className="text-gray-400">Not converted</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No tickets yet. Tickets appear here when a client submits one
                  through the portal.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination basePath="/tickets" params={{}} page={page} hasMore={hasMore} />

      <p className="mt-3 text-sm text-gray-500">
        Need to grant a client access?{" "}
        <Link href="/portal-users" className={`${buttonClass} !px-3 !py-1.5`}>
          Portal users
        </Link>
      </p>
    </div>
  );
}
