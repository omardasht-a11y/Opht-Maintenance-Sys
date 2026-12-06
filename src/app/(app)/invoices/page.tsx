import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Plus, Receipt } from "lucide-react";
import { db } from "@/db";
import { clients, invoices } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await requirePermission("billing:read");
  const { page: rawPage } = await searchParams;
  const page = parsePage(rawPage);

  const fetched = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      totalUsd: invoices.totalUsd,
      clientName: clients.name,
    })
    .from(invoices)
    .innerJoin(clients, eq(invoices.clientId, clients.id))
    .orderBy(desc(invoices.createdAt))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        description="Built from billable work orders and due contract fee periods. Voiding releases work orders for re-billing; records are never deleted."
        actions={
          can(user.role, "billing:write") ? (
            <Link href="/invoices/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              New invoice
            </Link>
          ) : undefined
        }
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">Number</th>
                  <th className="px-5 py-3 text-start">Client</th>
                  <th className="px-5 py-3 text-start">Issued</th>
                  <th className="px-5 py-3 text-start">Due</th>
                  <th className="px-5 py-3 text-start">Total</th>
                  <th className="px-5 py-3 text-start">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/invoices/${row.id}`}
                        className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                      >
                        {row.number ?? "—"}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.clientName}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.issueDate ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.dueDate ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                      {row.totalUsd} USD
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <StatusBadge
                        label={row.status}
                        tone={statusTone(row.status)}
                        className="capitalize"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="No invoices issued yet"
            description="Issue an invoice from resolved work orders and active contract fee periods."
            action={
              can(user.role, "billing:write") ? (
                <Link href="/invoices/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  New invoice
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination basePath="/invoices" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
