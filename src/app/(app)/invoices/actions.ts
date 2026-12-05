"use server";

import { z } from "zod";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  invoiceLines,
  invoices,
  settings,
  workOrders,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { nextInvoiceNumber } from "@/lib/wo-number";
import { billableData } from "@/lib/billing";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const issueSchema = z.object({
  clientId: z.string().uuid(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  notes: z.string().trim().max(2000).optional(),
});

const cents = (n: number) => Math.round(n * 100);

/**
 * Issue an invoice from the builder's selections. Amounts for contract fees
 * come from the server's own billing engine; labor hours and rates are the
 * manager's editable values from the form. The whole thing runs in one
 * transaction: if any work order was claimed by a concurrent invoice, the
 * issue aborts and nothing is written.
 */
export async function issueInvoice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const parsed = issueSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { clientId, dueDate, notes } = parsed.data;

  const data = await billableData(clientId);
  const woById = new Map(data.workOrders.map((w) => [w.id, w]));
  const feeByKey = new Map<string, (typeof data.contractFees)[number]>(
    data.contractFees.map(
      (f) => [`${f.contractId}:${f.deviceId}:${f.periodStart}`, f] as const,
    ),
  );

  type DraftLine = {
    kind: "labor" | "part" | "contract_fee" | "custom";
    description: string;
    quantity: number;
    unitPriceUsd: number;
    amountUsd: number;
    workOrderId?: string;
    deviceId?: string;
    periodStart?: string;
    periodEnd?: string;
    contractId?: string;
  };

  const lines: DraftLine[] = [];

  // Work-order lines: labor (hours × rate) and parts as separate lines.
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("wo_") || value !== "on") continue;
    const woId = key.slice(3);
    const wo = woById.get(woId);
    if (!wo) continue; // not billable anymore; ignore silently

    const hours = Number(formData.get(`hours_${woId}`) ?? wo.laborHours);
    const rate = Number(
      formData.get(`rate_${woId}`) ??
        wo.contractLaborRateUsd ??
        data.defaultLaborRateUsd ??
        0,
    );
    if (!Number.isFinite(hours) || hours < 0 || hours > 10_000) {
      return { error: `Invalid hours for work order ${wo.number}.` };
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 100_000) {
      return { error: `Invalid labor rate for work order ${wo.number}.` };
    }

    if (hours > 0) {
      const amount = cents(hours * rate) / 100;
      lines.push({
        kind: "labor",
        description: `Labor — ${wo.number} ${wo.deviceLabel}`,
        quantity: Math.round(hours * 100) / 100,
        unitPriceUsd: Math.round(rate * 100) / 100,
        amountUsd: amount,
        workOrderId: wo.id,
      });
    }
    if (wo.partsUsd > 0) {
      lines.push({
        kind: "part",
        description: `Parts — ${wo.number} ${wo.deviceLabel}`,
        quantity: 1,
        unitPriceUsd: wo.partsUsd,
        amountUsd: wo.partsUsd,
        workOrderId: wo.id,
      });
    }
  }

  // Contract fee lines: amounts always from the server's engine.
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("fee_") || value !== "on") continue;
    const fee = feeByKey.get(key.slice(4));
    if (!fee) continue;
    lines.push({
      kind: "contract_fee",
      description: `Maintenance ${fee.periodStart} → ${fee.periodEnd} — ${fee.contractNumber} ${fee.deviceLabel}`,
      quantity: 1,
      unitPriceUsd: Number(fee.periodicFeeUsd),
      amountUsd: Number(fee.periodicFeeUsd),
      deviceId: fee.deviceId,
      periodStart: fee.periodStart,
      periodEnd: fee.periodEnd,
      contractId: fee.contractId,
    });
  }

  // Manual custom lines.
  const descriptions = formData.getAll("customDesc").map(String);
  const quantities = formData.getAll("customQty").map(Number);
  const prices = formData.getAll("customPrice").map(Number);
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i].trim();
    const quantity = quantities[i];
    const price = prices[i];
    if (!description) continue;
    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 10_000 ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 1_000_000
    ) {
      return { error: `Invalid quantity or price for custom line "${description}".` };
    }
    lines.push({
      kind: "custom",
      description: description.slice(0, 500),
      quantity: Math.round(quantity * 100) / 100,
      unitPriceUsd: Math.round(price * 100) / 100,
      amountUsd: cents(quantity * price) / 100,
    });
  }

  if (lines.length === 0) {
    return { error: "Select at least one item to bill." };
  }

  const [settingsRow] = await db
    .select({ taxRatePercent: settings.taxRatePercent })
    .from(settings)
    .where(eq(settings.id, "default"))
    .limit(1);
  const taxRatePercent = Number(settingsRow?.taxRatePercent ?? "0");

  const subtotal = lines.reduce((sum, l) => sum + cents(l.amountUsd), 0) / 100;
  const tax = (cents(subtotal) * taxRatePercent) / 100 / 100;
  const total = (cents(subtotal) + cents(tax)) / 100;

  const today = new Date().toISOString().slice(0, 10);
  const number = await nextInvoiceNumber();

  const billedWoIds = lines
    .filter((l) => l.workOrderId)
    .map((l) => l.workOrderId as string);

  const invoiceId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(invoices)
      .values({
        number,
        clientId,
        contractId: lines.find((l) => l.contractId)?.contractId ?? null,
        status: "issued",
        issueDate: today,
        dueDate: dueDate || null,
        subtotalUsd: subtotal.toFixed(2),
        taxRatePercent: taxRatePercent.toFixed(2),
        taxUsd: tax.toFixed(2),
        totalUsd: total.toFixed(2),
        notes: notes || null,
        issuedAt: new Date(),
        createdBy: user.id,
      })
      .returning({ id: invoices.id });

    await tx.insert(invoiceLines).values(
      lines.map((l, i) => ({
        invoiceId: created.id,
        kind: l.kind,
        description: l.description,
        quantity: l.quantity.toFixed(2),
        unitPriceUsd: l.unitPriceUsd.toFixed(2),
        amountUsd: l.amountUsd.toFixed(2),
        workOrderId: l.workOrderId ?? null,
        deviceId: l.deviceId ?? null,
        periodStart: l.periodStart ?? null,
        periodEnd: l.periodEnd ?? null,
        position: i,
      })),
    );

    // Claim the work orders atomically: only rows still without an invoice
    // are updated. If another invoice claimed one first, roll everything back.
    // Closed work orders move to the terminal "invoiced" status; resolved
    // ones keep their status but are marked with the invoice.
    if (billedWoIds.length > 0) {
      const claimed = await tx
        .update(workOrders)
        .set({
          invoiceId: created.id,
          status: sql`case when ${workOrders.status} = 'closed' then 'invoiced' else ${workOrders.status} end`,
          updatedAt: new Date(),
        })
        .where(
          and(
            inArray(workOrders.id, billedWoIds),
            isNull(workOrders.invoiceId),
          ),
        )
        .returning({ id: workOrders.id });
      if (claimed.length !== billedWoIds.length) {
        throw new Error(
          "A work order was billed by another invoice at the same time. Nothing was saved; please review and try again.",
        );
      }
    }

    return created.id;
  });

  await recordAudit({
    actor: user,
    action: "issue",
    entity: "invoices",
    entityId: invoiceId,
    newValues: { number, clientId, subtotal, taxRatePercent, total, lines: lines.length },
    ipAddress: await clientIp(),
  });

  revalidatePath("/invoices");
  revalidatePath("/work-orders");
  redirect(`/invoices/${invoiceId}`);
}

export async function markInvoicePaid(id: string): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const [before] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, id))
    .limit(1);
  if (!before) return { error: "Invoice not found." };
  if (before.status !== "issued") {
    return { error: "Only issued invoices can be marked as paid." };
  }

  await db
    .update(invoices)
    .set({ status: "paid", paidAt: new Date(), updatedAt: new Date() })
    .where(eq(invoices.id, id));

  await recordAudit({
    actor: user,
    action: "mark_paid",
    entity: "invoices",
    entityId: id,
    oldValues: { status: before.status },
    newValues: { status: "paid" },
    ipAddress: await clientIp(),
  });

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`);
  return { success: "Invoice marked as paid." };
}

/**
 * Voiding never deletes: the invoice keeps its number and lines for the
 * audit trail, and the work orders it covered become billable again because
 * billability is derived from invoiceId.
 */
export async function voidInvoice(id: string): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const [before] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, id))
    .limit(1);
  if (!before) return { error: "Invoice not found." };
  if (before.status === "void") {
    return { error: "This invoice is already void." };
  }
  if (before.status === "paid") {
    return { error: "A paid invoice cannot be voided. Issue a credit note instead." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(invoices)
      .set({ status: "void", voidedAt: new Date(), updatedAt: new Date() })
      .where(eq(invoices.id, id));
    await tx
      .update(workOrders)
      .set({
        invoiceId: null,
        status: sql`case when ${workOrders.status} = 'invoiced' then 'closed' else ${workOrders.status} end`,
        updatedAt: new Date(),
      })
      .where(eq(workOrders.invoiceId, id));
  });

  await recordAudit({
    actor: user,
    action: "void",
    entity: "invoices",
    entityId: id,
    oldValues: { status: before.status },
    newValues: { status: "void" },
    ipAddress: await clientIp(),
  });

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/work-orders");
  return { success: "Invoice voided. Its work orders are billable again." };
}
