import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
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
  calibrationRecords,
  clients,
  deviceModels,
  devices,
  referenceStandards,
  sites,
  users,
} from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { isUuid, safeDispositionFilename } from "@/lib/db-errors";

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
  label: { width: 150, color: "#555" },
  value: { flex: 1 },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#eee",
    fontFamily: "Helvetica-Bold",
    padding: 4,
  },
  tableRow: {
    flexDirection: "row",
    padding: 4,
    borderBottomWidth: 0.25,
    borderBottomColor: "#ccc",
  },
  colParameter: { width: "34%" },
  colMeasured: { width: "22%" },
  colExpected: { width: "22%" },
  colTolerance: { width: "22%" },
  resultPass: { fontFamily: "Helvetica-Bold", color: "#166534" },
  resultFail: { fontFamily: "Helvetica-Bold", color: "#991b1b" },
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

  const [record] = await db
    .select({
      record: calibrationRecords,
      manufacturer: deviceModels.manufacturer,
      model: deviceModels.model,
      serialNumber: devices.serialNumber,
      siteName: sites.name,
      clientName: clients.name,
      standardName: referenceStandards.name,
      standardSerial: referenceStandards.serialNumber,
      performedByName: users.name,
    })
    .from(calibrationRecords)
    .innerJoin(devices, eq(calibrationRecords.deviceId, devices.id))
    .innerJoin(deviceModels, eq(devices.modelId, deviceModels.id))
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .innerJoin(clients, eq(sites.clientId, clients.id))
    .innerJoin(
      referenceStandards,
      eq(calibrationRecords.referenceStandardId, referenceStandards.id),
    )
    .leftJoin(users, eq(calibrationRecords.performedByUserId, users.id))
    .where(eq(calibrationRecords.id, id))
    .limit(1);

  if (!record) notFound();

  const settings = await getSettings();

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
          <Text style={styles.title}>Calibration Certificate</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Device</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Client</Text>
            <Text style={styles.value}>{record.clientName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Site</Text>
            <Text style={styles.value}>{record.siteName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Device</Text>
            <Text style={styles.value}>
              {record.manufacturer} {record.model}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Serial number</Text>
            <Text style={styles.value}>{record.serialNumber}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Calibration</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Performed on</Text>
            <Text style={styles.value}>{record.record.performedAt}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Performed by</Text>
            <Text style={styles.value}>{record.performedByName ?? "—"}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Result</Text>
            <Text
              style={
                record.record.result === "pass"
                  ? styles.resultPass
                  : styles.resultFail
              }
            >
              {record.record.result === "pass" ? "PASS" : "FAIL"}
            </Text>
          </View>
          {record.record.nextDueDate && (
            <View style={styles.row}>
              <Text style={styles.label}>Next calibration due</Text>
              <Text style={styles.value}>{record.record.nextDueDate}</Text>
            </View>
          )}
          {record.record.notes && (
            <View style={styles.row}>
              <Text style={styles.label}>Notes</Text>
              <Text style={styles.value}>{record.record.notes}</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Reference standard (traceability)
          </Text>
          <View style={styles.row}>
            <Text style={styles.label}>Instrument</Text>
            <Text style={styles.value}>{record.standardName}</Text>
          </View>
          {record.standardSerial && (
            <View style={styles.row}>
              <Text style={styles.label}>Serial number</Text>
              <Text style={styles.value}>{record.standardSerial}</Text>
            </View>
          )}
          <View style={styles.row}>
            <Text style={styles.label}>Certificate number</Text>
            <Text style={styles.value}>
              {record.record.standardCertificateNumber}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Certificate expiry</Text>
            <Text style={styles.value}>
              {record.record.standardCertificateExpiry}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Measured values</Text>
          <View style={styles.tableHeader}>
            <Text style={styles.colParameter}>Parameter</Text>
            <Text style={styles.colMeasured}>Measured</Text>
            <Text style={styles.colExpected}>Expected</Text>
            <Text style={styles.colTolerance}>Tolerance</Text>
          </View>
          {record.record.measuredValues.map((v, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={styles.colParameter}>{v.parameter}</Text>
              <Text style={styles.colMeasured}>{v.measured}</Text>
              <Text style={styles.colExpected}>{v.expected || "—"}</Text>
              <Text style={styles.colTolerance}>{v.tolerance || "—"}</Text>
            </View>
          ))}
        </View>

        <View style={styles.footer}>
          <Text>Performed by: ____________________</Text>
          <Text>Approved by: ____________________</Text>
        </View>
      </Page>
    </Document>
  );

  const buffer = await renderToBuffer(doc);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeDispositionFilename(`calibration-${record.record.performedAt}-${record.serialNumber}`)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
