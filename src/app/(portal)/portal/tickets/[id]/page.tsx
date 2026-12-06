import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  attachments,
  deviceModels,
  devices,
  ticketEvents,
  tickets,
  users,
} from "@/db/schema";
import { requirePortalUser } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/lib/tickets";
import { PortalTicketActions } from "./portal-ticket-actions";

export default async function PortalTicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePortalUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [ticket] = await db
    .select({
      id: tickets.id,
      number: tickets.number,
      title: tickets.title,
      description: tickets.description,
      status: tickets.status,
      priority: tickets.priority,
      workOrderId: tickets.workOrderId,
      createdAt: tickets.createdAt,
      deviceSerial: devices.serialNumber,
      deviceManufacturer: deviceModels.manufacturer,
      deviceModel: deviceModels.model,
    })
    .from(tickets)
    .leftJoin(devices, eq(tickets.deviceId, devices.id))
    .leftJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .where(and(eq(tickets.id, id), eq(tickets.clientId, user.clientId)))
    .limit(1);
  if (!ticket) notFound();

  const events = await db
    .select({
      id: ticketEvents.id,
      eventType: ticketEvents.eventType,
      body: ticketEvents.body,
      oldStatus: ticketEvents.oldStatus,
      newStatus: ticketEvents.newStatus,
      createdAt: ticketEvents.createdAt,
      authorName: users.name,
    })
    .from(ticketEvents)
    .innerJoin(users, eq(ticketEvents.authorUserId, users.id))
    .where(eq(ticketEvents.ticketId, ticket.id))
    .orderBy(asc(ticketEvents.createdAt));

  const photos = await db
    .select({
      id: attachments.id,
      fileName: attachments.fileName,
      sizeBytes: attachments.sizeBytes,
    })
    .from(attachments)
    .where(
      and(
        eq(attachments.kind, "ticket"),
        eq(attachments.entityId, ticket.id),
      ),
    )
    .orderBy(asc(attachments.createdAt));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/portal/tickets" className="text-sm text-gray-500 hover:text-gray-900">
          ← Tickets
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold text-gray-900">
            {ticket.number} — {ticket.title}
          </h1>
          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
            {TICKET_STATUS_LABELS[ticket.status]}
          </span>
          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
            {TICKET_PRIORITY_LABELS[ticket.priority] ?? ticket.priority} priority
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="text-sm font-medium text-gray-900">Your report</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">
              {ticket.description}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {ticket.deviceSerial && (
                <>
                  <dt className="text-gray-500">Device</dt>
                  <dd className="text-gray-900">
                    {ticket.deviceManufacturer} {ticket.deviceModel} — SN{" "}
                    {ticket.deviceSerial}
                  </dd>
                </>
              )}
              <dt className="text-gray-500">Submitted</dt>
              <dd className="text-gray-900">
                {ticket.createdAt.toISOString().slice(0, 16).replace("T", " ")}
              </dd>
              <dt className="text-gray-500">Work order</dt>
              <dd className="text-gray-900">
                {ticket.workOrderId ? (
                  <Link
                    href={`/portal/work-orders/${ticket.workOrderId}`}
                    className="underline hover:text-gray-600"
                  >
                    View service record
                  </Link>
                ) : (
                  <span className="text-gray-400">Not yet</span>
                )}
              </dd>
            </dl>
          </section>

          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="text-sm font-medium text-gray-900">Photos</h2>
            {photos.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">No photos attached.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {photos.map((p) => (
                  <li key={p.id}>
                    <a
                      href={`/api/attachments/${p.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="underline hover:text-gray-600"
                    >
                      {p.fileName}
                    </a>
                    <span className="ml-2 text-xs text-gray-400">
                      {Math.round(p.sizeBytes / 1024)} KB
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="text-sm font-medium text-gray-900">Updates</h2>
            <ol className="mt-3 space-y-3">
              {events.map((e) => (
                <li key={e.id} className="border-l-2 border-gray-200 pl-3">
                  <p className="text-sm text-gray-900">
                    {e.eventType === "status_change"
                      ? `Status: ${e.oldStatus ?? "—"} → ${e.newStatus ?? "—"}`
                      : e.eventType === "conversion"
                        ? "Converted to a work order"
                        : e.eventType === "created"
                          ? "Ticket submitted"
                          : "Comment"}
                  </p>
                  {e.body && (
                    <p className="whitespace-pre-wrap text-sm text-gray-600">
                      {e.body}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-gray-400">
                    {e.authorName} ·{" "}
                    {e.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </p>
                </li>
              ))}
              {events.length === 0 && (
                <li className="text-sm text-gray-500">No updates yet.</li>
              )}
            </ol>
          </section>
        </div>

        <div>
          <PortalTicketActions ticketId={ticket.id} status={ticket.status} />
        </div>
      </div>
    </div>
  );
}
