import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { Building2, Plus, Upload } from "lucide-react";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { buttonClass, buttonSecondaryClass } from "@/lib/form-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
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
  const [user, { tr }] = await Promise.all([
    requirePermission("clients:read"),
    getI18n(),
  ]);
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
    <div className="space-y-5">
      <PageHeader
        title="Clients"
        description="Hospitals, eye centers, and ophthalmology clinics served by your engineering team."
        actions={
          can(user.role, "clients:write") ? (
            <>
              <Link href="/import" className={buttonSecondaryClass}>
                <Upload className="h-4 w-4 text-[#0F766E]" />
                {tr("CSV import")}
              </Link>
              <Link href="/clients/new" className={buttonClass}>
                <Plus className="h-4 w-4" />
                {tr("Add client")}
              </Link>
            </>
          ) : undefined
        }
      />

      <Card>
        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 text-start">{tr("Organization")}</th>
                  <th className="px-5 py-3 text-start">{tr("Primary contact")}</th>
                  <th className="px-5 py-3 text-start">{tr("Email")}</th>
                  <th className="px-5 py-3 text-start">{tr("Phone")}</th>
                  <th className="px-5 py-3 text-start">{tr("Sites")}</th>
                  <th className="px-5 py-3 text-start">{tr("Devices")}</th>
                  <th className="px-5 py-3 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {row.name}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {row.contactName ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {row.email ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.phone ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      {row.siteCount}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-700">
                      {row.deviceCount}
                    </td>
                    <td className="px-5 py-3.5 text-end">
                      <Link
                        href={`/clients/${row.id}/edit`}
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
            icon={<Building2 className="h-5 w-5" />}
            title="No clients registered yet"
            description="Add your first hospital or eye center, or bulk-import your client list via CSV."
            action={
              can(user.role, "clients:write") ? (
                <Link href="/clients/new" className={buttonClass}>
                  <Plus className="h-4 w-4" />
                  {tr("Add client")}
                </Link>
              ) : undefined
            }
          />
        )}
      </Card>

      <Pagination basePath="/clients" params={{}} page={page} hasMore={hasMore} />
    </div>
  );
}
