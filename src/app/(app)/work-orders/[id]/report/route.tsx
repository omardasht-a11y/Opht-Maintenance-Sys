import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import React from "react";
import {
  Document,
  Image,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import { db } from "@/db";
import {
  clients,
  deviceModels,
  devices,
  sites,
  users,
  workOrderEvents,
  workOrderParts,
  workOrders,
} from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { getI18n } from "@/lib/i18n/server";
import { pdfFontFamily } from "@/lib/pdf/fonts";
import { isUuid, safeDispositionFilename } from "@/lib/db-errors";
import {
  ACTION_CODE_LABELS,
  EST_RESULT_LABELS,
  FAILURE_CODE_LABELS,
  WORK_ORDER_PRIORITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
} from "@/lib/work-orders";

export const runtime = "nodejs";

function fmtDateTime(d: Date | null): string {
  return d ? d.toISOString().slice(0, 16).replace("T", " ") : "—";
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }
  const isClient = session.user.role === "client";
  if (!isClient && !can(session.user.role, "devices:read")) {
    return new Response("Forbidden", { status: 403 });
  }

  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [{ locale, tr }, [wo]] = await Promise.all([
    getI18n(),
    db
      .select({
        wo: workOrders,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serialNumber: devices.serialNumber,
        assetTag: devices.assetTag,
        siteName: sites.name,
        siteAddress: sites.address,
        clientId: clients.id,
        clientName: clients.name,
        technicianName: users.name,
      })
      .from(workOrders)
      .innerJoin(devices, eq(workOrders.deviceId, devices.id))
      .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
      .innerJoin(sites, eq(devices.siteId, sites.id))
      .innerJoin(clients, eq(sites.clientId, clients.id))
      .leftJoin(users, eq(workOrders.assignedTechnicianId, users.id))
      .where(eq(workOrders.id, id))
      .limit(1),
  ]);

  if (!wo) notFound();
  if (isClient && wo.clientId !== session.user.clientId) {
    return new Response("Forbidden", { status: 403 });
  }

  const isAr = locale === "ar";
  const font = pdfFontFamily(locale);
  const rowDir = isAr ? ("row-reverse" as const) : ("row" as const);
  const textAlign = isAr ? ("right" as const) : ("left" as const);
  const endAlign = isAr ? ("left" as const) : ("right" as const);

  const styles = StyleSheet.create({
    page: {
      padding: 40,
      fontSize: 9.5,
      fontFamily: font as string,
      color: "#0F172A",
    },
    header: {
      marginBottom: 16,
      paddingBottom: 10,
      borderBottomWidth: 1.5,
      borderBottomColor: "#0B2545",
    },
    company: {
      fontSize: 13,
      fontWeight: 700,
      color: "#0B2545",
      textAlign,
    },
    companyMeta: { color: "#475569", marginTop: 2, fontSize: 8.5, textAlign },
    title: {
      fontSize: 15,
      fontWeight: 700,
      marginTop: 10,
      color: "#0F766E",
      textAlign,
    },
    section: { marginTop: 12 },
    sectionTitle: {
      fontSize: 10.5,
      fontWeight: 700,
      color: "#0B2545",
      marginBottom: 5,
      borderBottomWidth: 0.75,
      borderBottomColor: "#CBD5E1",
      paddingBottom: 3,
      textAlign,
    },
    row: { flexDirection: rowDir, marginBottom: 3 },
    label: { width: 135, color: "#475569", textAlign },
    value: { flex: 1, color: "#0F172A", textAlign },
    tableHeader: {
      flexDirection: rowDir,
      backgroundColor: "#F1F5F9",
      fontWeight: 700,
      padding: 5,
      borderBottomWidth: 1,
      borderBottomColor: "#CBD5E1",
    },
    tableRow: {
      flexDirection: rowDir,
      padding: 5,
      borderBottomWidth: 0.5,
      borderBottomColor: "#E2E8F0",
    },
    colPart: { width: "52%", textAlign },
    colQty: { width: "14%", textAlign: endAlign },
    colUnit: { width: "17%", textAlign: endAlign },
    colTotal: { width: "17%", textAlign: endAlign },
    totalRow: {
      flexDirection: rowDir,
      padding: 6,
      backgroundColor: "#F8FAFC",
      fontWeight: 700,
    },
    footer: {
      position: "absolute",
      bottom: 36,
      left: 40,
      right: 40,
      flexDirection: rowDir,
      justifyContent: "space-between",
      borderTopWidth: 0.75,
      borderTopColor: "#94A3B8",
      paddingTop: 10,
      fontSize: 9,
      color: "#334155",
    },
  });

  const [events, parts, settings] = await Promise.all([
    db
      .select({ event: workOrderEvents, actorName: users.name })
      .from(workOrderEvents)
      .leftJoin(users, eq(workOrderEvents.actorUserId, users.id))
      .where(eq(workOrderEvents.workOrderId, id))
      .orderBy(asc(workOrderEvents.createdAt)),
    db
      .select()
      .from(workOrderParts)
      .where(eq(workOrderParts.workOrderId, id))
      .orderBy(asc(workOrderParts.createdAt)),
    getSettings(),
  ]);

  const minutesTotal = events.reduce(
    (sum, e) => sum + (e.event.minutes ?? 0),
    0,
  );
  const partsTotal = parts.reduce(
    (sum, p) => sum + Number(p.unitCostUsd) * p.quantity,
    0,
  );

  const cur = isAr ? "دولار" : "USD";

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          {settings.companyName && (
            <Text style={styles.company}>{settings.companyName}</Text>
          )}
          {settings.companyAddress && (
            <Text style={styles.companyMeta}>{settings.companyAddress}</Text>
          )}
          {(settings.companyPhone || settings.companyEmail) && (
            <Text style={styles.companyMeta}>
              {[settings.companyPhone, settings.companyEmail]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          )}
          <Text style={styles.title}>
            {isAr
              ? `تقرير الخدمة والصيانة — ${wo.wo.number}`
              : `Service Report — ${wo.wo.number}`}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isAr ? "بيانات العميل والجهاز" : "Client and device"}
          </Text>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "العميل" : "Client"}</Text>
            <Text style={styles.value}>{wo.clientName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "الموقع" : "Site"}</Text>
            <Text style={styles.value}>
              {wo.siteName}
              {wo.siteAddress ? `, ${wo.siteAddress}` : ""}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "الجهاز" : "Device"}</Text>
            <Text style={styles.value}>
              {wo.manufacturer} {wo.model}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "الرقم التسلسلي" : "Serial number"}
            </Text>
            <Text style={styles.value}>{wo.serialNumber}</Text>
          </View>
          {wo.assetTag && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "رمز الأصل" : "Asset tag"}
              </Text>
              <Text style={styles.value}>{wo.assetTag}</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isAr ? "تفاصيل أمر العمل" : "Work order"}
          </Text>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "الحالة" : "Status"}</Text>
            <Text style={styles.value}>
              {tr(WORK_ORDER_STATUS_LABELS[wo.wo.status])}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "الأولوية" : "Priority"}</Text>
            <Text style={styles.value}>
              {tr(WORK_ORDER_PRIORITY_LABELS[wo.wo.priority])}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "تاريخ الفتح" : "Opened"}</Text>
            <Text style={styles.value}>{fmtDateTime(wo.wo.openedAt)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "تاريخ الإغلاق" : "Closed"}
            </Text>
            <Text style={styles.value}>{fmtDateTime(wo.wo.closedAt)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "الفني المكلّف" : "Technician"}
            </Text>
            <Text style={styles.value}>
              {wo.technicianName ?? (isAr ? "غير معيّن" : "Unassigned")}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "تقرير العطل" : "Fault report"}
            </Text>
            <Text style={styles.value}>{wo.wo.faultReport}</Text>
          </View>
          {wo.wo.resolutionNotes && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "الحل والإصلاح" : "Resolution"}
              </Text>
              <Text style={styles.value}>{wo.wo.resolutionNotes}</Text>
            </View>
          )}
          {wo.wo.failureCode && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "رمز العطل" : "Failure code"}
              </Text>
              <Text style={styles.value}>
                {FAILURE_CODE_LABELS[wo.wo.failureCode]?.[locale] ??
                  wo.wo.failureCode}
              </Text>
            </View>
          )}
          {wo.wo.actionCode && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "الإجراء المتخذ" : "Action taken"}
              </Text>
              <Text style={styles.value}>
                {ACTION_CODE_LABELS[wo.wo.actionCode]?.[locale] ??
                  wo.wo.actionCode}
              </Text>
            </View>
          )}
        </View>

        {wo.wo.estPerformed && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {isAr
                ? "اختبار السلامة الكهربائية (IEC 62353)"
                : "Electrical Safety Test (IEC 62353)"}
            </Text>
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "النتيجة" : "EST Result"}
              </Text>
              <Text style={styles.value}>
                {wo.wo.estResult
                  ? (EST_RESULT_LABELS[wo.wo.estResult]?.[locale] ??
                    wo.wo.estResult)
                  : "—"}
              </Text>
            </View>
            {wo.wo.estEarthResistanceOhm && (
              <View style={styles.row}>
                <Text style={styles.label}>
                  {isAr ? "مقاومة التأريض" : "Earth resistance"}
                </Text>
                <Text style={styles.value}>
                  {wo.wo.estEarthResistanceOhm} Ohm
                </Text>
              </View>
            )}
            {wo.wo.estLeakageCurrentUa && (
              <View style={styles.row}>
                <Text style={styles.label}>
                  {isAr ? "تيار التسريب" : "Leakage current"}
                </Text>
                <Text style={styles.value}>
                  {wo.wo.estLeakageCurrentUa} uA
                </Text>
              </View>
            )}
          </View>
        )}

        {parts.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {isAr ? "قطع الغيار المستخدمة" : "Parts used"}
            </Text>
            <View style={styles.tableHeader}>
              <Text style={styles.colPart}>
                {isAr ? "قطعة الغيار" : "Part"}
              </Text>
              <Text style={styles.colQty}>{isAr ? "الكمية" : "Qty"}</Text>
              <Text style={styles.colUnit}>
                {isAr ? `السعر (${cur})` : "Unit (USD)"}
              </Text>
              <Text style={styles.colTotal}>
                {isAr ? `الإجمالي (${cur})` : "Total (USD)"}
              </Text>
            </View>
            {parts.map((p) => (
              <View key={p.id} style={styles.tableRow}>
                <Text style={styles.colPart}>{p.partName}</Text>
                <Text style={styles.colQty}>{p.quantity}</Text>
                <Text style={styles.colUnit}>
                  {Number(p.unitCostUsd).toFixed(2)}
                </Text>
                <Text style={styles.colTotal}>
                  {(Number(p.unitCostUsd) * p.quantity).toFixed(2)}
                </Text>
              </View>
            ))}
            <View style={styles.totalRow}>
              <Text style={styles.colPart}>
                {isAr ? "إجمالي قطع الغيار" : "Parts total"}
              </Text>
              <Text style={styles.colQty} />
              <Text style={styles.colUnit} />
              <Text style={styles.colTotal}>
                {partsTotal.toFixed(2)} {cur}
              </Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isAr ? "سجل الخدمة والوقت" : "Service history"}
          </Text>
          {events.map((e) => (
            <View key={e.event.id} style={styles.row}>
              <Text style={styles.label}>
                {fmtDateTime(e.event.createdAt)}
              </Text>
              <Text style={styles.value}>
                {e.event.eventType === "status_change"
                  ? isAr
                    ? `تغيير الحالة: ${e.event.fromStatus ?? "؟"} ← ${e.event.toStatus ?? "؟"}`
                    : `Status: ${e.event.fromStatus ?? "?"} → ${e.event.toStatus ?? "?"}`
                  : e.event.eventType === "time_entry"
                    ? isAr
                      ? `وقت عمل: ${e.event.minutes} دقيقة${e.event.note ? ` — ${e.event.note}` : ""}`
                      : `Time: ${e.event.minutes} min${e.event.note ? ` — ${e.event.note}` : ""}`
                    : e.event.eventType === "part_added"
                      ? isAr
                        ? `قطعة غيار: ${e.event.note ?? ""}`
                        : `Part: ${e.event.note ?? ""}`
                      : (e.event.note ?? e.event.eventType)}
                {" — "}
                {e.actorName ?? (isAr ? "النظام" : "System")}
              </Text>
            </View>
          ))}
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "إجمالي وقت العمل" : "Labor total"}
            </Text>
            <Text style={styles.value}>
              {isAr
                ? `${Math.floor(minutesTotal / 60)} ساعة ${minutesTotal % 60} دقيقة`
                : `${Math.floor(minutesTotal / 60)}h ${minutesTotal % 60}m`}
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View>
            <Text>
              {isAr
                ? "توقيع الفني: ____________________"
                : "Technician signature: ____________________"}
            </Text>
          </View>
          <View style={{ alignItems: isAr ? "flex-start" : "flex-end" }}>
            {wo.wo.customerSignatureData ? (
              <>
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                <Image
                  src={wo.wo.customerSignatureData}
                  style={{ width: 130, height: 38, marginBottom: 2 }}
                />
                <Text style={{ fontSize: 8 }}>
                  {isAr ? "توقيع العميل: " : "Client: "}
                  {wo.wo.customerSignerName ?? ""}
                  {wo.wo.customerSignedAt
                    ? ` (${fmtDateTime(wo.wo.customerSignedAt)})`
                    : ""}
                </Text>
              </>
            ) : (
              <Text>
                {isAr
                  ? "توقيع العميل: ____________________"
                  : "Client signature: ____________________"}
              </Text>
            )}
          </View>
        </View>
      </Page>
    </Document>
  );

  const buffer = await renderToBuffer(doc);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeDispositionFilename(wo.wo.number)}-service-report.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
