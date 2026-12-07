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
import { clients, invoiceLines, invoices } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { isUuid, safeDispositionFilename } from "@/lib/db-errors";
import { getLocale } from "@/lib/i18n/server";
import { translatePhrase, type Locale } from "@/lib/i18n/messages";
import { ensurePdfFontsRegistered } from "@/lib/pdf/fonts";

export const runtime = "nodejs";

function makeStyles(isAr: boolean) {
  const font = isAr ? "IBMPlexArabic" : "Helvetica";
  const fontBold = isAr ? "IBMPlexArabic" : "Helvetica-Bold";
  const align = isAr ? ("right" as const) : ("left" as const);
  const endAlign = isAr ? ("left" as const) : ("right" as const);
  const rowDir = isAr ? ("row-reverse" as const) : ("row" as const);

  return StyleSheet.create({
    page: { padding: 40, fontSize: 10, fontFamily: font, color: "#0F172A" },
    company: { fontSize: 14, fontFamily: fontBold, fontWeight: 700, textAlign: align, color: "#0B2545" },
    companyMeta: { color: "#475569", marginTop: 2, textAlign: align, fontSize: 9 },
    title: { fontSize: 16, fontFamily: fontBold, fontWeight: 700, marginTop: 18, textAlign: align, color: "#0B2545" },
    meta: { marginTop: 6, color: "#334155", textAlign: align, fontSize: 9.5 },
    section: { marginTop: 18 },
    sectionTitle: {
      fontSize: 10.5,
      fontFamily: fontBold,
      fontWeight: 700,
      marginBottom: 6,
      borderBottomWidth: 0.75,
      borderBottomColor: "#0B2545",
      paddingBottom: 3,
      textAlign: align,
    },
    tableHeader: {
      flexDirection: rowDir,
      backgroundColor: "#0B2545",
      color: "#FFFFFF",
      fontFamily: fontBold,
      fontWeight: 700,
      padding: 6,
      fontSize: 9,
    },
    tableRow: {
      flexDirection: rowDir,
      padding: 6,
      borderBottomWidth: 0.4,
      borderBottomColor: "#CBD5E1",
      fontSize: 9,
    },
    colDesc: { width: "52%", textAlign: align },
    colQty: { width: "10%", textAlign: endAlign },
    colUnit: { width: "19%", textAlign: endAlign },
    colAmount: { width: "19%", textAlign: endAlign },
    totals: {
      marginTop: 14,
      alignSelf: isAr ? "flex-start" : "flex-end",
      width: "44%",
    },
    totalRow: {
      flexDirection: rowDir,
      justifyContent: "space-between",
      marginBottom: 3,
      fontSize: 9.5,
    },
    grandTotal: {
      flexDirection: rowDir,
      justifyContent: "space-between",
      fontFamily: fontBold,
      fontWeight: 700,
      borderTopWidth: 1,
      borderTopColor: "#0B2545",
      paddingTop: 5,
      marginTop: 4,
      fontSize: 10.5,
      color: "#0B2545",
    },
    notes: { marginTop: 22, color: "#475569", textAlign: align, fontSize: 9 },
  });
}

function InvoicePdf({
  invoice,
  locale,
}: {
  invoice: {
    number: string;
    status: string;
    clientName: string;
    issueDate: string | null;
    dueDate: string | null;
    subtotalUsd: string;
    taxRatePercent: string;
    taxUsd: string;
    totalUsd: string;
    notes: string | null;
    company: {
      name: string | null;
      address: string | null;
      email: string | null;
      phone: string | null;
    };
    lines: {
      id: string;
      kind: string;
      description: string;
      quantity: string;
      unitPriceUsd: string;
      amountUsd: string;
    }[];
  };
  locale: Locale;
}) {
  const isAr = locale === "ar";
  if (isAr) ensurePdfFontsRegistered();
  const s = makeStyles(isAr);
  const tr = (text: string) => translatePhrase(locale, text);

  return (
    <Document title={`${isAr ? "فاتورة" : "Invoice"} ${invoice.number}`}>
      <Page size="A4" style={s.page}>
        <View>
          <Text style={s.company}>
            {invoice.company.name ??
              (isAr ? "أوفت لصيانة أجهزة العيون" : "Opht Maintenance Pro")}
          </Text>
          {invoice.company.address && (
            <Text style={s.companyMeta}>{invoice.company.address}</Text>
          )}
          {(invoice.company.email || invoice.company.phone) && (
            <Text style={s.companyMeta}>
              {[invoice.company.email, invoice.company.phone]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          )}
        </View>

        <Text style={s.title}>
          {isAr ? `فاتورة رقم ${invoice.number}` : `Invoice ${invoice.number}`}
          {invoice.status === "void"
            ? isAr
              ? " (ملغاة)"
              : " (VOID)"
            : ""}
        </Text>
        <Text style={s.meta}>
          {isAr ? `العميل: ${invoice.clientName}` : `Bill to: ${invoice.clientName}`}
        </Text>
        <Text style={s.meta}>
          {invoice.issueDate
            ? `${isAr ? "تاريخ الإصدار" : "Issued"}: ${invoice.issueDate}`
            : ""}
          {invoice.dueDate
            ? `   ·   ${isAr ? "تاريخ الاستحقاق" : "Due"}: ${invoice.dueDate}`
            : ""}
          {`   ·   ${tr("Status")}: ${tr(invoice.status)}`}
        </Text>

        <View style={s.section}>
          <Text style={s.sectionTitle}>
            {isAr ? "بنود الفاتورة" : "Invoice items"}
          </Text>
          <View style={s.tableHeader}>
            <Text style={s.colDesc}>{tr("Description")}</Text>
            <Text style={s.colQty}>{tr("Qty")}</Text>
            <Text style={s.colUnit}>{tr("Unit price (USD)")}</Text>
            <Text style={s.colAmount}>{isAr ? "المبلغ" : "Amount"}</Text>
          </View>
          {invoice.lines.map((line) => (
            <View key={line.id} style={s.tableRow}>
              <Text style={s.colDesc}>{line.description}</Text>
              <Text style={s.colQty}>{line.quantity}</Text>
              <Text style={s.colUnit}>{line.unitPriceUsd} USD</Text>
              <Text style={s.colAmount}>{line.amountUsd} USD</Text>
            </View>
          ))}
        </View>

        <View style={s.totals}>
          <View style={s.totalRow}>
            <Text>{tr("Subtotal")}</Text>
            <Text>{invoice.subtotalUsd} USD</Text>
          </View>
          <View style={s.totalRow}>
            <Text>
              {isAr ? "ضريبة القيمة المضافة" : "VAT"} ({invoice.taxRatePercent}%)
            </Text>
            <Text>{invoice.taxUsd} USD</Text>
          </View>
          <View style={s.grandTotal}>
            <Text>{tr("Total")}</Text>
            <Text>{invoice.totalUsd} USD</Text>
          </View>
        </View>

        {invoice.notes && <Text style={s.notes}>{invoice.notes}</Text>}
      </Page>
    </Document>
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) notFound();
  const isClient = session.user.role === "client";
  if (!isClient && !can(session.user.role, "billing:read")) notFound();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [invoice] = await db
    .select({
      number: invoices.number,
      status: invoices.status,
      clientId: invoices.clientId,
      clientName: clients.name,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      subtotalUsd: invoices.subtotalUsd,
      taxRatePercent: invoices.taxRatePercent,
      taxUsd: invoices.taxUsd,
      totalUsd: invoices.totalUsd,
      notes: invoices.notes,
    })
    .from(invoices)
    .innerJoin(clients, eq(invoices.clientId, clients.id))
    .where(eq(invoices.id, id))
    .limit(1);
  if (!invoice || !invoice.number) notFound();
  if (
    isClient &&
    (invoice.clientId !== session.user.clientId || invoice.status === "draft")
  ) {
    notFound();
  }

  const [lines, settingsRow, locale] = await Promise.all([
    db
      .select({
        id: invoiceLines.id,
        kind: invoiceLines.kind,
        description: invoiceLines.description,
        quantity: invoiceLines.quantity,
        unitPriceUsd: invoiceLines.unitPriceUsd,
        amountUsd: invoiceLines.amountUsd,
      })
      .from(invoiceLines)
      .where(eq(invoiceLines.invoiceId, id))
      .orderBy(asc(invoiceLines.position)),
    getSettings(),
    getLocale(),
  ]);

  const buffer = await renderToBuffer(
    <InvoicePdf
      locale={locale}
      invoice={{
        number: invoice.number,
        status: invoice.status,
        clientName: invoice.clientName,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        subtotalUsd: invoice.subtotalUsd,
        taxRatePercent: invoice.taxRatePercent,
        taxUsd: invoice.taxUsd,
        totalUsd: invoice.totalUsd,
        notes: invoice.notes,
        company: {
          name: settingsRow.companyName,
          address: settingsRow.companyAddress,
          email: settingsRow.companyEmail,
          phone: settingsRow.companyPhone,
        },
        lines,
      }}
    />,
  );

  const safeName = safeDispositionFilename(`${invoice.number}.pdf`);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeName}"`,
      "Cache-Control": "no-store",
    },
  });
}
