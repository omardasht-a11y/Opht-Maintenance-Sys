import Link from "next/link";
import { and, count, desc, eq, ilike, type SQL } from "drizzle-orm";
import { Filter, ScrollText } from "lucide-react";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { requirePermission } from "@/lib/session";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, EmptyState } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { buttonSecondaryClass } from "@/lib/form-state";

const PAGE_SIZE = 50;

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{
    entity?: string;
    action?: string;
    actor?: string;
    page?: string;
  }>;
}) {
  const [, { locale, tr }] = await Promise.all([
    requirePermission("audit:read"),
    getI18n(),
  ]);
  const isAr = locale === "ar";
  const params = await searchParams;

  const entity = params.entity?.trim() || "";
  const action = params.action?.trim() || "";
  const actor = params.actor?.trim() || "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const conditions: SQL[] = [];
  if (entity) conditions.push(eq(auditLog.entity, entity));
  if (action) conditions.push(eq(auditLog.action, action));
  if (actor) conditions.push(ilike(auditLog.actorEmail, `%${actor}%`));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(auditLog).where(where),
    db
      .select()
      .from(auditLog)
      .where(where)
      .orderBy(desc(auditLog.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function buildUrl(nextPage: number) {
    const qs = new URLSearchParams();
    if (entity) qs.set("entity", entity);
    if (action) qs.set("action", action);
    if (actor) qs.set("actor", actor);
    if (nextPage > 1) qs.set("page", String(nextPage));
    const s = qs.toString();
    return s ? `/audit-log?${s}` : "/audit-log";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit log"
        description={
          isAr
            ? `سجل تدقيق غير قابل للتعديل لعمليات النظام وتسجيل الدخول (${total} سجل مطابق).`
            : `Append-only compliance trail of system mutations and sign-ins (${total} matching entries).`
        }
      />

      <Card className="p-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="filter-entity"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {tr("Entity")}
            </label>
            <input
              id="filter-entity"
              name="entity"
              defaultValue={entity}
              placeholder={tr("work_orders, invoices")}
              className="mt-1.5 w-44 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="filter-action"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {tr("Action")}
            </label>
            <input
              id="filter-action"
              name="action"
              defaultValue={action}
              placeholder={tr("create, issue, login")}
              className="mt-1.5 w-40 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="filter-actor"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              {tr("Actor email")}
            </label>
            <input
              id="filter-actor"
              name="actor"
              defaultValue={actor}
              placeholder={tr("search email…")}
              className="mt-1.5 w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <button type="submit" className={buttonSecondaryClass}>
            <Filter className="h-3.5 w-3.5" />
            {tr("Filter")}
          </button>
          {(entity || action || actor) && (
            <Link
              href="/audit-log"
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
                  <th className="px-5 py-3 text-start">{tr("Timestamp (UTC)")}</th>
                  <th className="px-5 py-3 text-start">{tr("Actor")}</th>
                  <th className="px-5 py-3 text-start">{tr("Action")}</th>
                  <th className="px-5 py-3 text-start">{tr("Entity")}</th>
                  <th className="px-5 py-3 text-start">{tr("Source / IP")}</th>
                  <th className="px-5 py-3 text-start">{tr("Changes")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="align-top transition hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {row.createdAt.toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-900">
                      {row.actorEmail ?? (
                        <span className="text-slate-400">{tr("System")}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        label={row.action}
                        tone={
                          row.action === "login"
                            ? "info"
                            : row.action === "delete" || row.action === "void"
                              ? "danger"
                              : "neutral"
                        }
                        dot={false}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700">
                      <div className="font-mono">{row.entity}</div>
                      {row.entityId && (
                        <div className="font-mono text-[11px] text-slate-400">
                          {row.entityId.slice(0, 8)}…
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <div>{row.source}</div>
                      {row.ipAddress && (
                        <div className="font-mono text-[11px] text-slate-400">
                          {row.ipAddress}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {row.oldValues || row.newValues ? (
                        <details>
                          <summary className="cursor-pointer font-medium text-[#0F766E] hover:underline">
                            {isAr ? "عرض التفاصيل" : "Inspect payload"}
                          </summary>
                          <pre className="mt-2 max-w-md overflow-x-auto rounded-lg bg-slate-50 p-2.5 font-mono text-[11px]">
                            {JSON.stringify(
                              { old: row.oldValues, new: row.newValues },
                              null,
                              2,
                            )}
                          </pre>
                        </details>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" />}
            title="No audit entries match the current filters"
          />
        )}
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-600">
          <span className="font-mono text-xs">
            {isAr ? `صفحة ${page} من ${totalPages}` : `Page ${page} of ${totalPages}`}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={buildUrl(page - 1)} className={buttonSecondaryClass}>
                {tr("Previous")}
              </Link>
            )}
            {page < totalPages && (
              <Link href={buildUrl(page + 1)} className={buttonSecondaryClass}>
                {tr("Next")}
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
