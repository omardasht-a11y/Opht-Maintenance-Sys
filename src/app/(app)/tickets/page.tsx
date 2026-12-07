import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { LifeBuoy, UserCheck, ExternalLink } from "lucide-react";
import { db } from "@/db";
import { clients, tickets, users } from "@/db/schema";
import { requireStaffUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";
import { buttonSecondaryClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [, { tr }] = await Promise.all([requireStaffUser(), getI18n()]);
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
    <div className="space-y-5">
      <PageHeader
        title="Client tickets"
        description="Maintenance requests submitted through the client portal. Convert a ticket into a work order to schedule field service."
        actions={
          <Link href="/portal-users" className={buttonSecondaryClass}>
            <UserCheck className="h-4 w-4 text-[#0F766E]" />
            {tr("Manage portal access")}
          </Link>
        }
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Issue")}</th>
                  <th className="px-5 py-3 text-start">{tr("Client")}</th>
                  <th className="px-5 py-3 text-start">{tr("Reporter")}</th>
                  <th className="px-5 py-3 text-start">{tr("Priority")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Work order")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/tickets/${row.id}`}
                        className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                      >
                        {row.number}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.title}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{row.clientName}</td>
                    <td className="px-5 py-3.5 text-slate-600">{row.reporterName}</td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={TICKET_PRIORITY_LABELS[row.priority] ?? row.priority}
                        tone={statusTone(row.priority)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={TICKET_STATUS_LABELS[row.status]}
                        tone={statusTone(row.status)}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                      {row.workOrderId ? (
                        <Link
                          href={`/work-orders/${row.workOrderId}`}
                          className="inline-flex items-center gap-1 font-medium text-[#0F766E] hover:underline"
                        >
                          {tr("Open WO")}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span className="text-slate-400">{tr("Not converted")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<LifeBuoy className="h-5 w-5" />}
            title="No client tickets yet"
            description="Tickets appear here as soon as a clinic or hospital submits an equipment issue through the portal."
          />
        )}
      </Card>

      <Pagination basePath="/tickets" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
