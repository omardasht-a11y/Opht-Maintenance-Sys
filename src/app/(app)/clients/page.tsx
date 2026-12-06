import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";
import {
  DEFAULT_PAGE_SIZE,
  Pagination,
  pageOffset,
  parsePage,
} from "@/components/pagination";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await requirePermission("clients:read");
  const { page: rawPage } = await searchParams;
  const page = parsePage(rawPage);

  const fetched = await db
    .select({
      id: clients.id,
      name: clients.name,
      contactName: clients.contactName,
      email: clients.email,
      phone: clients.phone,
      siteCount: sql<number>`(select count(*)::int from "sites" where "sites"."client_id" = "clients"."id")`,
      deviceCount: sql<number>`(select count(*)::int from "devices" join "sites" on "devices"."site_id" = "sites"."id" where "sites"."client_id" = "clients"."id")`,
    })
    .from(clients)
    .orderBy(desc(clients.createdAt))
    .limit(DEFAULT_PAGE_SIZE + 1)
    .offset(pageOffset(page));

  const hasMore = fetched.length > DEFAULT_PAGE_SIZE;
  const rows = fetched.slice(0, DEFAULT_PAGE_SIZE);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Clients</h1>
        {can(user.role, "clients:write") && (
          <Link href="/clients/new" className={buttonClass}>
            Add client
          </Link>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Contact</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 font-medium">Sites</th>
              <th className="px-4 py-3 font-medium">Devices</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">{row.name}</td>
                <td className="px-4 py-3 text-gray-600">{row.contactName ?? "—"}</td>
                <td className="px-4 py-3 text-gray-600">{row.email ?? "—"}</td>
                <td className="px-4 py-3 text-gray-600">{row.phone ?? "—"}</td>
                <td className="px-4 py-3 text-gray-600">{row.siteCount}</td>
                <td className="px-4 py-3 text-gray-600">{row.deviceCount}</td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/clients/${row.id}/edit`}
                    className="text-sm text-gray-900 underline hover:text-gray-600"
                  >
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No clients yet. Add your first client or use CSV import.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination basePath="/clients" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
