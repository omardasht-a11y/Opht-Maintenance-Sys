import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, invoices } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  issued: "bg-blue-50 text-blue-700",
  paid: "bg-green-50 text-green-700",
  void: "bg-red-50 text-red-700",
};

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
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Invoices</h1>
        {can(user.role, "billing:write") && (
          <Link href="/invoices/new" className={buttonClass}>
            New invoice
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-gray-600">
        Invoices are built from billable work orders and due contract fee
        periods, and numbered sequentially when issued. Voiding an invoice
        releases its work orders for billing again; nothing is ever deleted.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">Issued</th>
              <th className="px-4 py-3 font-medium">Due</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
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
                    href={`/invoices/${row.id}`}
                    className="underline hover:text-gray-600"
                  >
                    {row.number ?? "—"}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-600">{row.clientName}</td>
                <td className="px-4 py-3 text-gray-600">
                  {row.issueDate ?? "—"}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {row.dueDate ?? "—"}
                </td>
                <td className="px-4 py-3 text-gray-900">
                  {row.totalUsd} USD
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[row.status] ?? "bg-gray-100 text-gray-700"}`}
                  >
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No invoices yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination basePath="/invoices" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
