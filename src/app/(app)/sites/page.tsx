import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clients, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { can } from "@/lib/rbac";
import { buttonClass } from "@/lib/form-state";

export default async function SitesPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  const user = await requirePermission("sites:read");
  const { client: clientFilter } = await searchParams;

  const baseQuery = db
    .select({
      id: sites.id,
      name: sites.name,
      city: sites.city,
      country: sites.country,
      clientName: clients.name,
    })
    .from(sites)
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .orderBy(desc(sites.createdAt));

  const rows = clientFilter
    ? await baseQuery.where(eq(sites.clientId, clientFilter))
    : await baseQuery;

  const clientOptions = await db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .orderBy(clients.name);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Sites</h1>
        {can(user.role, "sites:write") && (
          <Link href="/sites/new" className={buttonClass}>
            Add site
          </Link>
        )}
      </div>

      <form className="mt-3 flex items-end gap-2" action="/sites">
        <div>
          <label htmlFor="client" className="block text-xs text-gray-500">
            Filter by client
          </label>
          <select
            id="client"
            name="client"
            defaultValue={clientFilter ?? ""}
            className="mt-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="">All clients</option>
            {clientOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
        >
          Apply
        </button>
      </form>

      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Site</th>
              <th className="px-4 py-3 font-medium">Client</th>
              <th className="px-4 py-3 font-medium">City</th>
              <th className="px-4 py-3 font-medium">Country</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-3 font-medium text-gray-900">{row.name}</td>
                <td className="px-4 py-3 text-gray-600">{row.clientName}</td>
                <td className="px-4 py-3 text-gray-600">{row.city ?? "—"}</td>
                <td className="px-4 py-3 text-gray-600">{row.country ?? "—"}</td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/sites/${row.id}/edit`}
                    className="text-sm text-gray-900 underline hover:text-gray-600"
                  >
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                  No sites found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
