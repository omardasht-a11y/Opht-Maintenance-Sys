import Link from "next/link";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { requirePortalUser } from "@/lib/session";

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  issued: "bg-blue-50 text-blue-700",
  paid: "bg-green-50 text-green-700",
  void: "bg-red-50 text-red-700",
};

export default async function PortalInvoicesPage() {
  const user = await requirePortalUser();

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
    <div>
      <h1 className="text-lg font-semibold text-gray-900">Invoices</h1>
      <p className="mt-1 text-sm text-gray-600">
        Invoices issued to your organization.
      </p>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Issued</th>
              <th className="px-4 py-3 font-medium">Due</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">
                  {row.number ? (
                    <Link
                      href={`/portal/invoices/${row.id}`}
                      className="underline hover:text-gray-600"
                    >
                      {row.number}
                    </Link>
                  ) : (
                    "Draft"
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">{row.issueDate ?? "—"}</td>
                <td className="px-4 py-3 text-gray-600">{row.dueDate ?? "—"}</td>
                <td className="px-4 py-3 text-gray-600">{row.totalUsd} USD</td>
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
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  No invoices yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
