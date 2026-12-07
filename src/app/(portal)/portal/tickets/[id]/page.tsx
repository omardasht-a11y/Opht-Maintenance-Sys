import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, LifeBuoy, Paperclip } from "lucide-react";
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
import { getI18n } from "@/lib/i18n/server";
import { TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS } from "@/lib/tickets";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { MediaGallery } from "@/components/ui/media-gallery";
import { PortalTicketActions } from "./portal-ticket-actions";

export default async function PortalTicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePortalUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { locale, t } = await getI18n();
  const isAr = locale === "ar";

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

  const [events, photos] = await Promise.all([
    db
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
      .orderBy(asc(ticketEvents.createdAt)),
    db
      .select({
        id: attachments.id,
        fileName: attachments.fileName,
        contentType: attachments.contentType,
        sizeBytes: attachments.sizeBytes,
      })
      .from(attachments)
      .where(
        and(eq(attachments.kind, "ticket"), eq(attachments.entityId, ticket.id)),
      )
      .orderBy(asc(attachments.createdAt)),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/portal/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.portal.tickets")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={`${ticket.number} — ${ticket.title}`}
            badge={
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={t(
                    `status.${ticket.status}`,
                    TICKET_STATUS_LABELS[ticket.status],
                  )}
                  tone={statusTone(ticket.status)}
                />
                <StatusBadge
                  label={t(
                    `status.${ticket.priority}`,
                    TICKET_PRIORITY_LABELS[ticket.priority] ?? ticket.priority,
                  )}
                  tone={statusTone(ticket.priority)}
                  dot={false}
                />
              </div>
            }
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-sm font-semibold text-slate-900">
                {isAr ? "بلاغك" : "Your report"}
              </h2>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {ticket.description}
            </p>
            <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
              {ticket.deviceSerial && (
                <div>
                  <dt className="text-xs text-slate-500">
                    {isAr ? "الجهاز" : "Device"}
                  </dt>
                  <dd className="font-medium text-slate-900">
                    {ticket.deviceManufacturer} {ticket.deviceModel} — SN{" "}
                    {ticket.deviceSerial}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "تاريخ الإرسال" : "Submitted"}
                </dt>
                <dd className="font-mono text-xs text-slate-700">
                  {ticket.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "أمر العمل" : "Work order"}
                </dt>
                <dd>
                  {ticket.workOrderId ? (
                    <Link
                      href={`/portal/work-orders/${ticket.workOrderId}`}
                      className="font-medium text-[#0F766E] hover:underline"
                    >
                      {isAr ? "عرض سجل الصيانة" : "View service record"}
                    </Link>
                  ) : (
                    <span className="text-slate-400">
                      {isAr ? "لم يُنشأ بعد" : "Not yet"}
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-[#0F766E]" />
              <h2 className="text-sm font-semibold text-slate-900">
                {isAr ? "الصور والفيديو المرفقة" : "Photos & videos"}
              </h2>
            </div>
            <MediaGallery items={photos} />
          </Card>

          <Card>
            <CardHeader title={isAr ? "التحديثات" : "Updates"} />
            <div className="p-5">
              <ol className="space-y-4">
                {events.map((e) => (
                  <li key={e.id} className="border-s-2 border-teal-200 ps-3.5">
                    <p className="text-sm font-medium text-slate-900">
                      {e.eventType === "status_change"
                        ? `${t("common.status")}: ${e.oldStatus ?? "—"} → ${e.newStatus ?? "—"}`
                        : e.eventType === "conversion"
                          ? isAr
                            ? "تم التحويل إلى أمر عمل"
                            : "Converted to a work order"
                          : e.eventType === "created"
                            ? isAr
                              ? "تم إرسال التذكرة"
                              : "Ticket submitted"
                            : isAr
                              ? "تعليق"
                              : "Comment"}
                    </p>
                    {e.body && (
                      <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600">
                        {e.body}
                      </p>
                    )}
                    <p className="mt-1 font-mono text-xs text-slate-400">
                      {e.authorName} ·{" "}
                      {e.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                    </p>
                  </li>
                ))}
                {events.length === 0 && (
                  <li className="text-sm text-slate-500">
                    {isAr ? "لا توجد تحديثات بعد." : "No updates yet."}
                  </li>
                )}
              </ol>
            </div>
          </Card>
        </div>

        <div>
          <Card className="p-5">
            <PortalTicketActions ticketId={ticket.id} status={ticket.status} />
          </Card>
        </div>
      </div>
    </div>
  );
}
