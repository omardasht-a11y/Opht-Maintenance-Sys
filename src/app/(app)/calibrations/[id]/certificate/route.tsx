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
import { getI18n } from "@/lib/i18n/server";
import { pdfFontFamily } from "@/lib/pdf/fonts";
import { isUuid, safeDispositionFilename } from "@/lib/db-errors";

export const runtime = "nodejs";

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

  const [{ locale }, [record]] = await Promise.all([
    getI18n(),
    db
      .select({
        record: calibrationRecords,
        manufacturer: deviceModels.manufacturer,
        model: deviceModels.model,
        serialNumber: devices.serialNumber,
        assetTag: devices.assetTag,
        siteName: sites.name,
        clientId: clients.id,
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
      .limit(1),
  ]);

  if (!record) notFound();
  if (isClient && record.clientId !== session.user.clientId) {
    return new Response("Forbidden", { status: 403 });
  }

  const settings = await getSettings();

  const isAr = locale === "ar";
  const font = pdfFontFamily(locale);
  const rowDir = isAr ? ("row-reverse" as const) : ("row" as const);
  const textAlign = isAr ? ("right" as const) : ("left" as const);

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
    label: { width: 150, color: "#475569", textAlign },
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
    colParameter: { width: "26%", textAlign },
    colAsFound: { width: "15%", textAlign },
    colAsLeft: { width: "15%", textAlign },
    colMeasured: { width: "16%", textAlign },
    colExpected: { width: "14%", textAlign },
    colTolerance: { width: "14%", textAlign },
    resultPass: { fontWeight: 700, color: "#15803D", textAlign },
    resultFail: { fontWeight: 700, color: "#B91C1C", textAlign },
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
            {isAr ? "شهادة معايرة جهاز طبي" : "Calibration Certificate"}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isAr ? "بيانات الجهاز" : "Device"}
          </Text>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "العميل" : "Client"}</Text>
            <Text style={styles.value}>{record.clientName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "الموقع" : "Site"}</Text>
            <Text style={styles.value}>{record.siteName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "الجهاز" : "Device"}</Text>
            <Text style={styles.value}>
              {record.manufacturer} {record.model}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "الرقم التسلسلي" : "Serial number"}
            </Text>
            <Text style={styles.value}>{record.serialNumber}</Text>
          </View>
          {record.assetTag && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "رمز الأصل" : "Asset tag"}
              </Text>
              <Text style={styles.value}>{record.assetTag}</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isAr ? "نتيجة المعايرة" : "Calibration"}
          </Text>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "تاريخ التنفيذ" : "Performed on"}
            </Text>
            <Text style={styles.value}>{record.record.performedAt}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "نُفّذت بواسطة" : "Performed by"}
            </Text>
            <Text style={styles.value}>{record.performedByName ?? "—"}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isAr ? "النتيجة" : "Result"}</Text>
            <Text
              style={
                record.record.result === "pass"
                  ? styles.resultPass
                  : styles.resultFail
              }
            >
              {record.record.result === "pass"
                ? isAr
                  ? "ناجح (مطابق للمواصفات)"
                  : "PASS"
                : isAr
                  ? "فاشل (غير مطابق)"
                  : "FAIL"}
            </Text>
          </View>
          {record.record.nextDueDate && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "تاريخ المعايرة القادمة" : "Next calibration due"}
              </Text>
              <Text style={styles.value}>{record.record.nextDueDate}</Text>
            </View>
          )}
          {(record.record.ambientTempC || record.record.relativeHumidityPct) && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "الظروف البيئية" : "Environmental conditions"}
              </Text>
              <Text style={styles.value}>
                {[
                  record.record.ambientTempC
                    ? `${record.record.ambientTempC} °C`
                    : null,
                  record.record.relativeHumidityPct
                    ? `${record.record.relativeHumidityPct} %RH`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          )}
          {record.record.notes && (
            <View style={styles.row}>
              <Text style={styles.label}>{isAr ? "ملاحظات" : "Notes"}</Text>
              <Text style={styles.value}>{record.record.notes}</Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isAr
              ? "المعيار المرجعي (سلسلة التتبع القياسي)"
              : "Reference standard (traceability)"}
          </Text>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "جهاز القياس المرجعي" : "Instrument"}
            </Text>
            <Text style={styles.value}>{record.standardName}</Text>
          </View>
          {record.standardSerial && (
            <View style={styles.row}>
              <Text style={styles.label}>
                {isAr ? "الرقم التسلسلي" : "Serial number"}
              </Text>
              <Text style={styles.value}>{record.standardSerial}</Text>
            </View>
          )}
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "رقم الشهادة" : "Certificate number"}
            </Text>
            <Text style={styles.value}>
              {record.record.standardCertificateNumber}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>
              {isAr ? "تاريخ انتهاء الشهادة" : "Certificate expiry"}
            </Text>
            <Text style={styles.value}>
              {record.record.standardCertificateExpiry}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {isAr ? "القيم المقاسة" : "Measured values"}
          </Text>
          <View style={styles.tableHeader}>
            <Text style={styles.colParameter}>
              {isAr ? "المعامل" : "Parameter"}
            </Text>
            <Text style={styles.colAsFound}>
              {isAr ? "قبل الضبط" : "As-Found"}
            </Text>
            <Text style={styles.colAsLeft}>
              {isAr ? "بعد الضبط" : "As-Left"}
            </Text>
            <Text style={styles.colMeasured}>
              {isAr ? "المقاسة" : "Measured"}
            </Text>
            <Text style={styles.colExpected}>
              {isAr ? "المتوقعة" : "Expected"}
            </Text>
            <Text style={styles.colTolerance}>
              {isAr ? "السماحية" : "Tolerance"}
            </Text>
          </View>
          {record.record.measuredValues.map((v, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={styles.colParameter}>{v.parameter}</Text>
              <Text style={styles.colAsFound}>{v.asFound || "—"}</Text>
              <Text style={styles.colAsLeft}>{v.asLeft || "—"}</Text>
              <Text style={styles.colMeasured}>{v.measured}</Text>
              <Text style={styles.colExpected}>{v.expected || "—"}</Text>
              <Text style={styles.colTolerance}>{v.tolerance || "—"}</Text>
            </View>
          ))}
        </View>

        <View style={styles.footer}>
          <Text>
            {isAr
              ? "مهندس المعايرة: ____________________"
              : "Performed by: ____________________"}
          </Text>
          <Text>
            {isAr
              ? "اعتماد الجودة: ____________________"
              : "Approved by: ____________________"}
          </Text>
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
