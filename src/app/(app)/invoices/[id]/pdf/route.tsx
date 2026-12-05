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

export const runtime = "nodejs";

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica" },
  company: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  companyMeta: { color: "#555", marginTop: 2 },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginTop: 20 },
  meta: { marginTop: 8, color: "#333" },
  section: { marginTop: 18 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    marginBottom: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: "#999",
    paddingBottom: 2,
  },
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
  colDesc: { width: "52%" },
  colQty: { width: "10%", textAlign: "right" },
  colUnit: { width: "19%", textAlign: "right" },
  colAmount: { width: "19%", textAlign: "right" },
  totals: { marginTop: 12, alignSelf: "flex-end", width: "40%" },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  grandTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    fontFamily: "Helvetica-Bold",
    borderTopWidth: 0.5,
    borderTopColor: "#999",
    paddingTop: 4,
    marginTop: 4,
  },
  footer: { marginTop: 30, color: "#555" },
});

function InvoicePdf({
  invoice,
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
}) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View>
          <Text style={styles.company}>
            {invoice.company.name ?? "Service company"}
          </Text>
          {invoice.company.address && (
            <Text style={styles.companyMeta}>{invoice.company.address}</Text>
          )}
          {(invoice.company.email || invoice.company.phone) && (
            <Text style={styles.companyMeta}>
              {[invoice.company.email, invoice.company.phone]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          )}
          <Text style={styles.title}>Invoice {invoice.number}</Text>
          <Text style={styles.meta}>Client: {invoice.clientName}</Text>
          <Text style={styles.meta}>
            Issued: {invoice.issueDate ?? "—"}
            {invoice.dueDate ? ` · Due: ${invoice.dueDate}` : ""}
            {invoice.status === "void" ? " · VOID" : ""}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lines</Text>
          <View style={styles.tableHeader}>
            <Text style={styles.colDesc}>Description</Text>
            <Text style={styles.colQty}>Qty</Text>
            <Text style={styles.colUnit}>Unit (USD)</Text>
            <Text style={styles.colAmount}>Amount (USD)</Text>
          </View>
          {invoice.lines.map((line) => (
            <View key={line.id} style={styles.tableRow} wrap={false}>
              <Text style={styles.colDesc}>{line.description}</Text>
              <Text style={styles.colQty}>{line.quantity}</Text>
              <Text style={styles.colUnit}>{line.unitPriceUsd}</Text>
              <Text style={styles.colAmount}>{line.amountUsd}</Text>
            </View>
          ))}
        </View>

        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text>Subtotal</Text>
            <Text>{invoice.subtotalUsd} USD</Text>
          </View>
          <View style={styles.totalRow}>
            <Text>VAT ({invoice.taxRatePercent}%)</Text>
            <Text>{invoice.taxUsd} USD</Text>
          </View>
          <View style={styles.grandTotal}>
            <Text>Total</Text>
            <Text>{invoice.totalUsd} USD</Text>
          </View>
        </View>

        {invoice.notes && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <Text>{invoice.notes}</Text>
          </View>
        )}

        <Text style={styles.footer}>
          {invoice.status === "paid"
            ? "Paid in full."
            : invoice.status === "void"
              ? "This invoice is void and holds no commercial value."
              : "Please reference the invoice number with your payment."}
        </Text>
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
  if (!can(session.user.role, "billing:read")) notFound();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [invoice] = await db
    .select({
      number: invoices.number,
      status: invoices.status,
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

  const lines = await db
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
    .orderBy(asc(invoiceLines.position));

  const settingsRow = await getSettings();

  const buffer = await renderToBuffer(
    <InvoicePdf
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

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeDispositionFilename(invoice.number)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
