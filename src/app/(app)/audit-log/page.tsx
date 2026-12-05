import Link from "next/link";
import { and, count, desc, eq, ilike, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { requirePermission } from "@/lib/session";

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
  await requirePermission("audit:read");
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
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Audit log</h1>
        <p className="mt-1 text-sm text-gray-600">
          Append-only record of system actions ({total} matching entries).
        </p>
      </div>

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4"
      >
        <div>
          <label
            htmlFor="filter-entity"
            className="block text-xs font-medium text-gray-700"
          >
            Entity
          </label>
          <input
            id="filter-entity"
            name="entity"
            defaultValue={entity}
            placeholder="e.g. work_orders, invoices"
            className="mt-1 w-44 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="filter-action"
            className="block text-xs font-medium text-gray-700"
          >
            Action
          </label>
          <input
            id="filter-action"
            name="action"
            defaultValue={action}
            placeholder="e.g. create, issue, login"
            className="mt-1 w-40 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="filter-actor"
            className="block text-xs font-medium text-gray-700"
          >
            Actor email
          </label>
          <input
            id="filter-actor"
            name="actor"
            defaultValue={actor}
            placeholder="search email…"
            className="mt-1 w-48 rounded-md border border-gray-300 px-2.5 py-1.5 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-800"
        >
          Filter
        </button>
        {(entity || action || actor) && (
          <Link
            href="/audit-log"
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Reset
          </Link>
        )}
      </form>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
              <th className="px-4 py-3 font-medium">Timestamp (UTC)</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Entity</th>
              <th className="px-4 py-3 font-medium">Source / IP</th>
              <th className="px-4 py-3 font-medium">Changes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-gray-100 align-top last:border-0"
              >
                <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                  {row.createdAt.toISOString().replace("T", " ").slice(0, 19)}
                </td>
                <td className="px-4 py-3 text-gray-900">
                  {row.actorEmail ?? <span className="text-gray-400">System</span>}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800">
                    {row.action}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-gray-700">
                  <div>{row.entity}</div>
                  {row.entityId && (
                    <div className="font-mono text-[11px] text-gray-400">
                      {row.entityId.slice(0, 8)}…
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-gray-600">
                  <div>{row.source}</div>
                  {row.ipAddress && (
                    <div className="font-mono text-[11px] text-gray-400">
                      {row.ipAddress}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-gray-600">
                  {row.oldValues || row.newValues ? (
                    <details>
                      <summary className="cursor-pointer text-gray-700 underline">
                        Inspect payload
                      </summary>
                      <pre className="mt-2 max-w-md overflow-x-auto rounded bg-gray-50 p-2 text-[11px]">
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
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No audit entries match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-gray-600">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={buildUrl(page - 1)}
                className="rounded border border-gray-300 bg-white px-3 py-1 hover:bg-gray-50"
              >
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildUrl(page + 1)}
                className="rounded border border-gray-300 bg-white px-3 py-1 hover:bg-gray-50"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
