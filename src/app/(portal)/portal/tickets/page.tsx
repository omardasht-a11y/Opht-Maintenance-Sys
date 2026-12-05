import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { tickets } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";
import { buttonClass } from "@/lib/form-state";

const STATUS_STYLES: Record<string, string> = {
  open: "bg-blue-50 text-blue-700",
  in_progress: "bg-amber-50 text-amber-700",
  resolved: "bg-green-50 text-green-700",
  closed: "bg-gray-100 text-gray-700",
};

export default async function PortalTicketsPage() {
  const user = await requirePortalUser();

  const rows = await db
    .select({
      id: tickets.id,
      number: tickets.number,
      title: tickets.title,
      status: tickets.status,
      priority: tickets.priority,
      workOrderId: tickets.workOrderId,
      createdAt: tickets.createdAt,
    })
    .from(tickets)
    .where(eq(tickets.clientId, user.clientId))
    .orderBy(desc(tickets.createdAt));

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Your tickets</h1>
        <Link href="/portal/tickets/new" className={buttonClass}>
          New ticket
        </Link>
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Report a problem with any of your devices. Our service team is notified
        as soon as you submit.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Submitted</th>
              <th className="px-4 py-3 font-medium">Work order</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">
                  <Link
                    href={`/portal/tickets/${row.id}`}
                    className="underline hover:text-gray-600"
                  >
                    {row.number}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.title}</td>
                <td className="px-4 py-3 text-gray-600">
                  {TICKET_PRIORITY_LABELS[row.priority] ?? row.priority}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[row.status] ?? "bg-gray-100 text-gray-700"}`}
                  >
                    {TICKET_STATUS_LABELS[row.status]}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.createdAt.toISOString().slice(0, 10)}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.workOrderId ? (
                    <Link
                      href={`/portal/work-orders/${row.workOrderId}`}
                      className="underline hover:text-gray-600"
                    >
                      View
                    </Link>
                  ) : (
                    <span className="text-gray-400">—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No tickets yet. Submit one when a device needs attention.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
