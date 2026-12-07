import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { Receipt } from "lucide-react";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";

export default async function PortalInvoicesPage() {
  const [user, { tr }] = await Promise.all([requirePortalUser(), getI18n()]);

  const rows = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      status: invoices.status,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      totalUsd: invoices.totalUsd,
    })
    .from(invoices)
    .where(and(eq(invoices.clientId, user.clientId), ne(invoices.status, "draft")))
    .orderBy(desc(invoices.createdAt));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        description="Issued service and maintenance-contract invoices for your organization."
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Number")}</th>
                  <th className="px-5 py-3 text-start">{tr("Issued")}</th>
                  <th className="px-5 py-3 text-start">{tr("Due")}</th>
                  <th className="px-5 py-3 text-start">{tr("Total")}</th>
                  <th className="px-5 py-3 text-start">{tr("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      {row.number ? (
                        <Link
                          href={`/portal/invoices/${row.id}`}
                          className="font-mono text-xs font-semibold text-[#0B2545] underline decoration-slate-300 underline-offset-4 hover:text-[#0F766E]"
                        >
                          {row.number}
                        </Link>
                      ) : (
                        "—"
                      )}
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
            title="No invoices yet"
            description="Invoices issued to your organization will appear here."
          />
        )}
      </Card>
    </div>
  );
}
