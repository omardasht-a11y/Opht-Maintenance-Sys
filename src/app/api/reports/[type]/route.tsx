import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { todayIso } from "@/lib/pm";
import { safeDispositionFilename } from "@/lib/db-errors";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/messages";
import { ensurePdfFontsRegistered } from "@/lib/pdf/fonts";
import {
  buildReport,
  type ReportColumn,
  type ReportData,
} from "@/lib/reports/builder";

export const runtime = "nodejs";

function makeStyles(isAr: boolean) {
  const font = isAr ? "IBMPlexArabic" : "Helvetica";
  const fontBold = isAr ? "IBMPlexArabic" : "Helvetica-Bold";
  const align = isAr ? ("right" as const) : ("left" as const);
  const rowDir = isAr ? ("row-reverse" as const) : ("row" as const);

  return StyleSheet.create({
    page: {
      padding: 32,
      fontSize: 8.5,
      fontFamily: font,
      color: "#0F172A",
    },
    headerRow: {
      flexDirection: rowDir,
      justifyContent: "space-between",
      borderBottomWidth: 1,
      borderBottomColor: "#0B2545",
      paddingBottom: 8,
      marginBottom: 12,
    },
    company: {
      fontSize: 12,
      fontFamily: fontBold,
      fontWeight: 700,
      color: "#0B2545",
      textAlign: align,
    },
    companyMeta: { fontSize: 8, color: "#475569", marginTop: 2, textAlign: align },
    docTitle: {
      fontSize: 13,
      fontFamily: fontBold,
      fontWeight: 700,
      color: "#0B2545",
      textAlign: isAr ? "left" : "right",
    },
    docSub: {
      fontSize: 8,
      color: "#475569",
      marginTop: 2,
      textAlign: isAr ? "left" : "right",
    },
    summaryRow: {
      flexDirection: rowDir,
      gap: 8,
      marginBottom: 12,
    },
    summaryBox: {
      flex: 1,
      backgroundColor: "#F8FAFC",
      borderWidth: 0.5,
      borderColor: "#CBD5E1",
      borderRadius: 4,
      padding: 6,
    },
    summaryLabel: {
      fontSize: 7.5,
      color: "#64748B",
      textAlign: align,
    },
    summaryValue: {
      fontSize: 11,
      fontFamily: fontBold,
      fontWeight: 700,
      color: "#0B2545",
      marginTop: 2,
      textAlign: align,
    },
    tableHeader: {
      flexDirection: rowDir,
      backgroundColor: "#0B2545",
      color: "#FFFFFF",
      fontFamily: fontBold,
      fontWeight: 700,
      paddingVertical: 5,
      paddingHorizontal: 4,
      fontSize: 7.5,
    },
    tableRow: {
      flexDirection: rowDir,
      paddingVertical: 4,
      paddingHorizontal: 4,
      borderBottomWidth: 0.4,
      borderBottomColor: "#E2E8F0",
      fontSize: 7.5,
    },
    tableRowAlt: {
      backgroundColor: "#F8FAFC",
    },
    cell: {
      paddingRight: isAr ? 0 : 4,
      paddingLeft: isAr ? 4 : 0,
      textAlign: align,
    },
    footer: {
      position: "absolute",
      bottom: 18,
      left: 32,
      right: 32,
      flexDirection: rowDir,
      justifyContent: "space-between",
      fontSize: 7,
      color: "#64748B",
      borderTopWidth: 0.5,
      borderTopColor: "#E2E8F0",
      paddingTop: 5,
    },
  });
}

function ClinicalReportPdf({
  report,
  company,
  generatedAt,
  locale,
}: {
  report: ReportData;
  company: {
    name: string | null;
    address: string | null;
    email: string | null;
    phone: string | null;
  };
  generatedAt: string;
  locale: Locale;
}) {
  const isAr = locale === "ar";
  if (isAr) ensurePdfFontsRegistered();
  const s = makeStyles(isAr);

  return (
    <Document title={report.title}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.company}>
              {company.name ??
                (isAr ? "أوفت لصيانة أجهزة العيون" : "Opht Maintenance Pro")}
            </Text>
            {(company.address || company.email || company.phone) && (
              <Text style={s.companyMeta}>
                {[company.address, company.email, company.phone]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            )}
          </View>
          <View>
            <Text style={s.docTitle}>{report.title}</Text>
            <Text style={s.docSub}>{report.subtitle}</Text>
          </View>
        </View>

        {report.summary.length > 0 && (
          <View style={s.summaryRow}>
            {report.summary.map((item) => (
              <View key={item.label} style={s.summaryBox}>
                <Text style={s.summaryLabel}>{item.label}</Text>
                <Text style={s.summaryValue}>{item.value}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={s.tableHeader} fixed>
          {report.columns.map((col) => (
            <Text key={col.label} style={[s.cell, { width: col.width }]}>
              {col.label}
            </Text>
          ))}
        </View>

        {report.rows.length === 0 ? (
          <View style={s.tableRow}>
            <Text style={s.cell}>
              {isAr
                ? "لا توجد سجلات مطابقة لهذا التقرير."
                : "No records found for this report."}
            </Text>
          </View>
        ) : (
          report.rows.map((row, idx) => (
            <View
              key={idx}
              style={[s.tableRow, idx % 2 === 1 ? s.tableRowAlt : {}]}
              wrap={false}
            >
              {row.map((val, cIdx) => (
                <Text
                  key={cIdx}
                  style={[
                    s.cell,
                    { width: report.columns[cIdx]?.width ?? "15%" },
                  ]}
                >
                  {val}
                </Text>
              ))}
            </View>
          ))
        )}

        <View style={s.footer} fixed>
          <Text>
            {isAr
              ? `تم الإنشاء بواسطة أوفت للصيانة · ${generatedAt} UTC`
              : `Generated by Opht Maintenance Pro · ${generatedAt} UTC`}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              isAr
                ? `صفحة ${pageNumber} من ${totalPages}`
                : `Page ${pageNumber} of ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}

function escapeCsvCell(v: string): string {
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function toCsv(columns: ReportColumn[], rows: string[][]): string {
  const header = columns.map((c) => escapeCsvCell(c.label)).join(",");
  const body = rows
    .map((r) => r.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");
  return `\uFEFF${header}\r\n${body}`;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (session.user.role === "client") {
    return new Response("Forbidden", { status: 403 });
  }

  const { type } = await params;
  if (type === "billing" && !can(session.user.role, "billing:read")) {
    return new Response("Forbidden", { status: 403 });
  }
  if (
    type === "technician-activity" &&
    session.user.role !== "admin" &&
    session.user.role !== "service_manager"
  ) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!can(session.user.role, "devices:read")) {
    return new Response("Forbidden", { status: 403 });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "pdf";
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");
  const technicianIdParam = url.searchParams.get("technicianId");
  const locale = await getLocale();
  const today = todayIso();

  const report = await buildReport(
    type,
    today,
    locale,
    fromParam,
    toParam,
    technicianIdParam,
  );
  if (!report) {
    return new Response("Report not found", { status: 404 });
  }

  if (format === "csv") {
    const csv = toCsv(report.columns, report.rows);
    const filename = safeDispositionFilename(`${report.filename}.csv`);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const settings = await getSettings();
  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ");
  const buffer = await renderToBuffer(
    <ClinicalReportPdf
      report={report}
      company={{
        name: settings.companyName,
        address: settings.companyAddress,
        email: settings.companyEmail,
        phone: settings.companyPhone,
      }}
      generatedAt={generatedAt}
      locale={locale}
    />,
  );
  const filename = safeDispositionFilename(`${report.filename}.pdf`);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
