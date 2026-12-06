import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  deviceModels,
  devices,
  sites,
  users,
  workOrderEvents,
  workOrderParts,
  workOrders,
} from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";

/**
 * Full work-order record for the client: everything the service team sees,
 * internal notes included, scoped to the client's own organization.
 */
export default async function PortalWorkOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePortalUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [wo] = await db
    .select({
      id: workOrders.id,
      number: workOrders.number,
      faultReport: workOrders.faultReport,
      type: workOrders.type,
      priority: workOrders.priority,
      status: workOrders.status,
      resolutionNotes: workOrders.resolutionNotes,
      openedAt: workOrders.openedAt,
      closedAt: workOrders.closedAt,
      serialNumber: devices.serialNumber,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      siteName: sites.name,
      technicianName: users.name,
    })
    .from(workOrders)
    .innerJoin(devices, eq(workOrders.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
    .where(and(eq(workOrders.id, id), eq(sites.clientId, user.clientId)))
    .limit(1);
  if (!wo) notFound();

  const events = await db
    .select({
      id: workOrderEvents.id,
      eventType: workOrderEvents.eventType,
      note: workOrderEvents.note,
      minutes: workOrderEvents.minutes,
      fromStatus: workOrderEvents.fromStatus,
      toStatus: workOrderEvents.toStatus,
      createdAt: workOrderEvents.createdAt,
      authorName: users.name,
    })
    .from(workOrderEvents)
    .leftJoin(users, eq(workOrderEvents.actorUserId, users.id))
    .where(eq(workOrderEvents.workOrderId, wo.id))
    .orderBy(asc(workOrderEvents.createdAt));

  const partsUsed = await db
    .select({
      id: workOrderParts.id,
      partName: workOrderParts.partName,
      quantity: workOrderParts.quantity,
      unitCostUsd: workOrderParts.unitCostUsd,
    })
    .from(workOrderParts)
    .where(eq(workOrderParts.workOrderId, wo.id))
    .orderBy(asc(workOrderParts.createdAt));

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/portal/work-orders"
          className="text-sm text-gray-500 hover:text-gray-900"
        >
          ← Work orders
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold text-gray-900">
            Work order {wo.number}
          </h1>
          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
            {wo.status.replace("_", " ")}
          </span>
        </div>
      </div>

      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-medium text-gray-900">Details</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-gray-500">Device</dt>
          <dd className="text-gray-900">
            {wo.manufacturer} {wo.model} — SN {wo.serialNumber}
          </dd>
          <dt className="text-gray-500">Site</dt>
          <dd className="text-gray-900">{wo.siteName}</dd>
          <dt className="text-gray-500">Type</dt>
          <dd className="text-gray-900">{wo.type}</dd>
          <dt className="text-gray-500">Priority</dt>
          <dd className="text-gray-900">{wo.priority}</dd>
          <dt className="text-gray-500">Technician</dt>
          <dd className="text-gray-900">{wo.technicianName ?? "Not assigned"}</dd>
          <dt className="text-gray-500">Opened</dt>
          <dd className="text-gray-900">
            {wo.openedAt.toISOString().slice(0, 16).replace("T", " ")}
          </dd>
          <dt className="text-gray-500">Closed</dt>
          <dd className="text-gray-900">
            {wo.closedAt
              ? wo.closedAt.toISOString().slice(0, 16).replace("T", " ")
              : "—"}
          </dd>
        </dl>
        <div className="mt-4">
          <p className="text-sm font-medium text-gray-900">Fault report</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
            {wo.faultReport}
          </p>
        </div>
        {wo.resolutionNotes && (
          <div className="mt-4">
            <p className="text-sm font-medium text-gray-900">Resolution</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
              {wo.resolutionNotes}
            </p>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-medium text-gray-900">Parts used</h2>
        {partsUsed.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">No parts recorded.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {partsUsed.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span className="text-gray-900">
                  {p.partName} × {p.quantity}
                </span>
                <span className="text-gray-600">{p.unitCostUsd} USD / unit</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-medium text-gray-900">Service history</h2>
        <ol className="mt-3 space-y-3">
          {events.map((e) => (
            <li key={e.id} className="border-l-2 border-gray-200 pl-3">
              <p className="text-sm text-gray-900">
                {e.eventType === "status_change"
                  ? `Status: ${e.fromStatus ?? "—"} → ${e.toStatus ?? "—"}`
                  : e.eventType === "time_entry"
                    ? `Labor logged (${e.minutes ?? 0} min)`
                    : e.eventType.replace("_", " ")}
              </p>
              {e.note && (
                <p className="whitespace-pre-wrap text-sm text-gray-600">{e.note}</p>
              )}
              <p className="mt-0.5 text-xs text-gray-400">
                {e.authorName ?? "System"} ·{" "}
                {e.createdAt.toISOString().slice(0, 16).replace("T", " ")}
              </p>
            </li>
          ))}
          {events.length === 0 && (
            <li className="text-sm text-gray-500">No events recorded.</li>
          )}
        </ol>
      </section>
    </div>
  );
}
