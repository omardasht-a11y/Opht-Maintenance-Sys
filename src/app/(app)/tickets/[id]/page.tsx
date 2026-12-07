import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, isNotNull, ne } from "drizzle-orm";
import { ArrowLeft, Paperclip, LifeBuoy, MessageCircle } from "lucide-react";
import { db } from "@/db";
import {
  attachments,
  clients,
  deviceModels,
  devices,
  sites,
  ticketEvents,
  tickets,
  users,
} from "@/db/schema";
import { requireStaffUser } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import { getI18n } from "@/lib/i18n/server";
import { TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS } from "@/lib/tickets";
import { buildWhatsAppWebUrl } from "@/lib/whatsapp";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge, statusTone } from "@/components/ui/status-badge";
import { MediaGallery } from "@/components/ui/media-gallery";
import { TicketActions } from "./ticket-actions";

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaffUser();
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
      clientName: clients.name,
      reporterName: users.name,
      reporterEmail: users.email,
      deviceSerial: devices.serialNumber,
      deviceManufacturer: deviceModels.manufacturer,
      deviceModel: deviceModels.model,
      siteName: sites.name,
    })
    .from(tickets)
    .innerJoin(clients, eq(tickets.clientId, clients.id))
    .innerJoin(users, eq(tickets.clientUserId, users.id))
    .leftJoin(devices, eq(tickets.deviceId, devices.id))
    .leftJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .leftJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(tickets.id, id))
    .limit(1);
  if (!ticket) notFound();

  const [events, photos, deviceOptions, staffWithPhone] = await Promise.all([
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
        createdAt: attachments.createdAt,
      })
      .from(attachments)
      .where(
        and(eq(attachments.kind, "ticket"), eq(attachments.entityId, ticket.id)),
      )
      .orderBy(asc(attachments.createdAt)),
    db
      .select({
        id: devices.id,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serialNumber: devices.serialNumber,
      })
      .from(devices)
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(tickets, eq(sites.clientId, tickets.clientId))
      .where(eq(tickets.id, ticket.id))
      .orderBy(devices.serialNumber),
    db
      .select({ id: users.id, name: users.name, phone: users.phone })
      .from(users)
      .where(
        and(
          ne(users.role, "client"),
          eq(users.active, true),
          isNotNull(users.phone),
        ),
      )
      .orderBy(asc(users.name)),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t("nav.tickets")}
        </Link>
        <div className="mt-2">
          <PageHeader
            title={`${ticket.number} — ${ticket.title}`}
            subtitle={`${ticket.clientName} · ${ticket.reporterName}`}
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
                {isAr ? "تفاصيل البلاغ" : "Reported issue"}
              </h2>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {ticket.description}
            </p>
            <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "العميل" : "Client"}
                </dt>
                <dd className="font-medium text-slate-900">
                  {ticket.clientName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "المبلّغ" : "Reported by"}
                </dt>
                <dd className="text-slate-800">
                  {ticket.reporterName}{" "}
                  <span className="font-mono text-xs text-slate-500">
                    ({ticket.reporterEmail})
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "الجهاز" : "Device"}
                </dt>
                <dd className="text-slate-800">
                  {ticket.deviceSerial
                    ? `${ticket.deviceManufacturer} ${ticket.deviceModel} — SN ${ticket.deviceSerial}`
                    : isAr
                      ? "غير محدد"
                      : "Not specified"}
                </dd>
              </div>
              {ticket.siteName && (
                <div>
                  <dt className="text-xs text-slate-500">
                    {isAr ? "الموقع" : "Site"}
                  </dt>
                  <dd className="text-slate-800">{ticket.siteName}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-slate-500">
                  {isAr ? "أمر العمل" : "Work order"}
                </dt>
                <dd>
                  {ticket.workOrderId ? (
                    <Link
                      href={`/work-orders/${ticket.workOrderId}`}
                      className="font-medium text-[#0F766E] hover:underline"
                    >
                      {isAr ? "فتح أمر العمل" : "Open work order"}
                    </Link>
                  ) : (
                    <span className="text-slate-400">
                      {isAr ? "لم يُحوَّل بعد" : "Not converted yet"}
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
                {isAr ? "الصور والفيديو والمرفقات" : "Photos, videos & attachments"}
              </h2>
            </div>
            <MediaGallery items={photos} />
          </Card>

          <Card>
            <CardHeader title={isAr ? "السجل الزمني" : "History"} />
            <div className="p-5">
              <ol className="space-y-4">
                {events.map((e) => (
                  <li
                    key={e.id}
                    className="border-s-2 border-teal-200 ps-3.5"
                  >
                    <p className="text-sm font-medium text-slate-900">
                      {e.eventType === "status_change"
                        ? `${t("common.status")}: ${e.oldStatus ?? "—"} → ${e.newStatus ?? "—"}`
                        : e.eventType === "conversion"
                          ? isAr
                            ? "تم التحويل إلى أمر عمل"
                            : "Converted to work order"
                          : e.eventType === "created"
                            ? isAr
                              ? "تم إنشاء التذكرة"
                              : "Ticket created"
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
                    {isAr ? "لا توجد أحداث بعد." : "No events yet."}
                  </li>
                )}
              </ol>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          {staffWithPhone.length > 0 && (
            <Card className="p-5">
              <div className="mb-2.5 flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[#25D366]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {isAr ? "إشعار مهندس عبر واتساب" : "Notify engineer via WhatsApp"}
                </h2>
              </div>
              <p className="mb-3 text-xs text-slate-500">
                {isAr
                  ? "افتح محادثة واتساب ويب برسالة جاهزة لتفاصيل البلاغ واضغط إرسال."
                  : "Opens WhatsApp Web with pre-filled ticket details ready to send."}
              </p>
              <div className="flex flex-wrap gap-2">
                {staffWithPhone.map((s) => {
                  const msg = isAr
                    ? `تذكرة عطل جديدة: ${ticket.number}\nالعميل: ${ticket.clientName}${ticket.siteName ? ` (${ticket.siteName})` : ""}\nالجهاز: ${ticket.deviceSerial ? `${ticket.deviceManufacturer} ${ticket.deviceModel} — S/N ${ticket.deviceSerial}` : "غير محدد"}\nالعنوان: ${ticket.title}\nالتفاصيل: ${ticket.description}\nالرابط: https://opht-maintenance-sys.vercel.app/tickets/${ticket.id}`
                    : `New Support Ticket: ${ticket.number}\nClient: ${ticket.clientName}${ticket.siteName ? ` (${ticket.siteName})` : ""}\nDevice: ${ticket.deviceSerial ? `${ticket.deviceManufacturer} ${ticket.deviceModel} — S/N ${ticket.deviceSerial}` : "Unspecified"}\nTitle: ${ticket.title}\nDetails: ${ticket.description}\nLink: https://opht-maintenance-sys.vercel.app/tickets/${ticket.id}`;
                  const href = buildWhatsAppWebUrl(s.phone, msg);
                  if (!href) return null;
                  return (
                    <a
                      key={s.id}
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1EBE5D]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {s.name}
                    </a>
                  );
                })}
              </div>
            </Card>
          )}
          <Card className="p-5">
            <TicketActions
              ticketId={ticket.id}
              status={ticket.status}
              hasWorkOrder={Boolean(ticket.workOrderId)}
              deviceOptions={deviceOptions.map((d) => ({
                id: d.id,
                label: `${d.manufacturer} ${d.model} — SN ${d.serialNumber}`,
              }))}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
