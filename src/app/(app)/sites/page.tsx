import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Filter, MapPin, Plus } from "lucide-react";
import { db } from "@/db";
import { clients, sites } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { isUuid } from "@/lib/db-errors";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";

export default async function SitesPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  const [user, { tr }] = await Promise.all([
    requirePermission("sites:read"),
    getI18n(),
  ]);
  const { client: clientFilter } = await searchParams;
  const validClient =
    clientFilter && isUuid(clientFilter) ? clientFilter : undefined;

  const [rows, clientOptions] = await Promise.all([
    db
      .select({
        id: sites.id,
        name: sites.name,
        city: sites.city,
        country: sites.country,
        clientName: clients.name,
      })
      .from(sites)
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .where(validClient ? eq(sites.clientId, validClient) : undefined)
      .orderBy(desc(sites.createdAt)),
    db
      .select({ id: clients.id, name: clients.name })
      .from(clients)
      .orderBy(clients.name),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sites"
        description="Physical clinic branches, surgical suites, and hospital departments where equipment is installed."
        actions={
          can(user.role, "sites:write") ? (
            <Link href="/sites/new" className={buttonClass}>
              <Plus className="h-4 w-4" />
              {tr("Add site")}
            </Link>
          ) : undefined
        }
      />

      <Card className="p-4">
        <form className="flex flex-wrap items-end gap-3" action="/sites">
          <div>
            <label
              htmlFor="client"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {tr("Client organization")}
            </label>
            <select
              id="client"
              name="client"
              defaultValue={validClient ?? ""}
              className="mt-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
            >
              <option value="">{tr("All clients")}</option>
              {clientOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={buttonSecondaryClass}>
            <Filter className="h-3.5 w-3.5" />
            {tr("Apply")}
          </button>
          {validClient && (
            <Link
              href="/sites"
              className="inline-flex h-10 items-center px-2 text-xs font-medium text-slate-500 underline hover:text-slate-900"
            >
              {tr("Reset")}
            </Link>
          )}
        </form>
      </Card>

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Site")}</th>
                  <th className="px-5 py-3 text-start">{tr("Client")}</th>
                  <th className="px-5 py-3 text-start">{tr("City")}</th>
                  <th className="px-5 py-3 text-start">{tr("Country")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.name}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{row.clientName}</td>
                    <td className="px-5 py-3.5 text-slate-600">{row.city ?? "—"}</td>
                    <td className="px-5 py-3.5 text-slate-600">{row.country ?? "—"}</td>
                    <td className="px-5 py-3.5 text-end">
                      <Link
                        href={`/sites/${row.id}/edit`}
                        className="text-xs font-medium text-[#0F766E] hover:text-[#0B2545] hover:underline"
                      >
                        {tr("Edit")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<MapPin className="h-5 w-5" />}
            title="No sites found"
            description="Add clinic locations to assign ophthalmic devices."
            action={
              can(user.role, "sites:write") ? (
                <Link href="/sites/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add site")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>
    </div>
  );
}
