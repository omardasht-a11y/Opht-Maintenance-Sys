import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ExternalLink, LifeBuoy, Plus } from "lucide-react";
import { db } from "@/db";
import { tickets } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";
import { buttonClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

export default async function PortalTicketsPage() {
  const [user, { tr }] = await Promise.all([requirePortalUser(), getI18n()]);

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
    <div className="space-y-5">
      <PageHeader
        title="Support tickets"
        description="Report an issue with any of your devices. Our biomedical engineering team is notified immediately."
        actions={
          <Link href="/portal/tickets/new" className={buttonClass}>
            <Plus className="h-4 w-4" />
            {tr("New ticket")}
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
                  <th className="px-5 py-3 text-start">{tr("Title")}</th>
                  <th className="px-5 py-3 text-start">{tr("Priority")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                  <th className="px-5 py-3 text-start">{tr("Submitted")}</th>
                  <th className="px-5 py-3 text-start">{tr("Work order")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/portal/tickets/${row.id}`}
                        className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                      >
                        {row.number}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.title}
                    </td>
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
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.createdAt.toISOString().slice(0, 10)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                      {row.workOrderId ? (
                        <Link
                          href={`/portal/work-orders/${row.workOrderId}`}
                          className="inline-flex items-center gap-1 font-medium text-[#0F766E] hover:underline"
                        >
                          {tr("View WO")}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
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
            title="No tickets yet"
            description="Submit a ticket whenever an ophthalmic instrument needs inspection or service."
            action={
              <Link href="/portal/tickets/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {tr("New ticket")}
              </Link>
            }
          />
        )}
      </Card>
    </div>
  );
}
