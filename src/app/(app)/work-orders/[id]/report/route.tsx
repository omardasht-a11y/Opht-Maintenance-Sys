import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import React from "react";
import {
  Document,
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
import { isUuid, safeDispositionFilename } from "@/lib/db-errors";
import {
  WORK_ORDER_PRIORITY_LABELS,
  WORK_ORDER_STATUS_LABELS,
} from "@/lib/work-orders";

export const runtime = "nodejs";

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica" },
  header: { marginBottom: 20 },
  company: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  companyMeta: { color: "#555", marginTop: 2 },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginTop: 16 },
  section: { marginTop: 14 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    marginBottom: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: "#999",
    paddingBottom: 2,
  },
  row: { flexDirection: "row", marginBottom: 2 },
  label: { width: 130, color: "#555" },
  value: { flex: 1 },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#eee",
    fontFamily: "Helvetica-Bold",
    padding: 4,
  },
  tableRow: { flexDirection: "row", padding: 4, borderBottomWidth: 0.25, borderBottomColor: "#ccc" },
  colPart: { width: "55%" },
  colQty: { width: "15%" },
  colUnit: { width: "15%" },
  colTotal: { width: "15%", textAlign: "right" },
  totalRow: { flexDirection: "row", padding: 4, fontFamily: "Helvetica-Bold" },
  footer: {
    position: "absolute",
    bottom: 40,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.5,
    borderTopColor: "#999",
    paddingTop: 8,
  },
});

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
  if (!can(session.user.role, "devices:read")) {
    return new Response("Forbidden", { status: 403 });
  }

  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [wo] = await db
    .select({
      wo: workOrders,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
      siteAddress: sites.address,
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
    .limit(1);

  if (!wo) notFound();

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
          <Text style={styles.title}>Service Report — {wo.wo.number}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Client and device</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Client</Text>
            <Text style={styles.value}>{wo.clientName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Site</Text>
            <Text style={styles.value}>
              {wo.siteName}
              {wo.siteAddress ? `, ${wo.siteAddress}` : ""}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Device</Text>
            <Text style={styles.value}>
              {wo.manufacturer} {wo.model}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Serial number</Text>
            <Text style={styles.value}>{wo.serialNumber}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Work order</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Status</Text>
            <Text style={styles.value}>{WORK_ORDER_STATUS_LABELS[wo.wo.status]}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Priority</Text>
            <Text style={styles.value}>
              {WORK_ORDER_PRIORITY_LABELS[wo.wo.priority]}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Opened</Text>
            <Text style={styles.value}>{fmtDateTime(wo.wo.openedAt)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Closed</Text>
            <Text style={styles.value}>{fmtDateTime(wo.wo.closedAt)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Technician</Text>
            <Text style={styles.value}>{wo.technicianName ?? "Unassigned"}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Fault report</Text>
            <Text style={styles.value}>{wo.wo.faultReport}</Text>
          </View>
          {wo.wo.resolutionNotes && (
            <View style={styles.row}>
              <Text style={styles.label}>Resolution</Text>
              <Text style={styles.value}>{wo.wo.resolutionNotes}</Text>
            </View>
          )}
        </View>

        {parts.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Parts</Text>
            <View style={styles.tableHeader}>
              <Text style={styles.colPart}>Part</Text>
              <Text style={styles.colQty}>Qty</Text>
              <Text style={styles.colUnit}>Unit (USD)</Text>
              <Text style={styles.colTotal}>Total (USD)</Text>
            </View>
            {parts.map((p) => (
              <View key={p.id} style={styles.tableRow}>
                <Text style={styles.colPart}>{p.partName}</Text>
                <Text style={styles.colQty}>{p.quantity}</Text>
                <Text style={styles.colUnit}>{Number(p.unitCostUsd).toFixed(2)}</Text>
                <Text style={styles.colTotal}>
                  {(Number(p.unitCostUsd) * p.quantity).toFixed(2)}
                </Text>
              </View>
            ))}
            <View style={styles.totalRow}>
              <Text style={styles.colPart}>Parts total</Text>
              <Text style={styles.colTotal}>{partsTotal.toFixed(2)}</Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Service history</Text>
          {events.map((e) => (
            <View key={e.event.id} style={styles.row}>
              <Text style={styles.label}>{fmtDateTime(e.event.createdAt)}</Text>
              <Text style={styles.value}>
                {e.event.eventType === "status_change"
                  ? `Status: ${e.event.fromStatus ?? "?"} → ${e.event.toStatus ?? "?"}`
                  : e.event.eventType === "time_entry"
                    ? `Time: ${e.event.minutes} min${e.event.note ? ` — ${e.event.note}` : ""}`
                    : e.event.eventType === "part_added"
                      ? `Part: ${e.event.note ?? ""}`
                      : e.event.note ?? e.event.eventType}
                {" — "}
                {e.actorName ?? "System"}
              </Text>
            </View>
          ))}
          <View style={styles.row}>
            <Text style={styles.label}>Labor total</Text>
            <Text style={styles.value}>
              {Math.floor(minutesTotal / 60)}h {minutesTotal % 60}m
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text>Technician signature: ____________________</Text>
          <Text>Client signature: ____________________</Text>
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
