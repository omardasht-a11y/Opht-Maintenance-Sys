"use server";

import { z } from "zod";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  invoiceLines,
  invoicePayments,
  invoices,
  settings,
  workOrders,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { nextInvoiceNumber } from "@/lib/wo-number";
import { billableData, computeInvoiceTotals } from "@/lib/billing";
import {
  DomainError,
  isUuid,
  mapActionError,
  optionalIsoDateSchema,
} from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const issueSchema = z.object({
  clientId: z.string().uuid(),
  dueDate: optionalIsoDateSchema,
  notes: z.string().trim().max(2000).optional(),
});

const toCents = (n: number) => Math.round(n * 100);

function parseOptionalNumber(raw: FormDataEntryValue | null, fallback: number): number {
  if (raw === null) return fallback;
  const trimmed = String(raw).trim();
  if (trimmed === "") return fallback;
  return Number(trimmed);
}

/**
 * Issue an invoice from the builder's selections. Amounts for contract fees
 * come from the server's own billing engine; labor hours and rates are the
 * manager's editable values from the form. Runs in one atomic transaction:
 * if any work order or contract fee period was claimed concurrently, the
 * transaction rolls back (including the invoice number counter).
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
    amountCents: number;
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
    if (!wo) continue;

    const hours = parseOptionalNumber(formData.get(`hours_${woId}`), wo.laborHours);
    const defaultRate = Number(wo.contractLaborRateUsd ?? data.defaultLaborRateUsd ?? 0);
    const rate = parseOptionalNumber(formData.get(`rate_${woId}`), defaultRate);

    if (!Number.isFinite(hours) || hours < 0 || hours > 10_000) {
      return { error: `Invalid hours for work order ${wo.number}.` };
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 100_000) {
      return { error: `Invalid labor rate for work order ${wo.number}.` };
    }

    if (hours > 0) {
      const roundedHours = Math.round(hours * 100) / 100;
      const roundedRate = Math.round(rate * 100) / 100;
      lines.push({
        kind: "labor",
        description: `Labor — ${wo.number} ${wo.deviceLabel}`,
        quantity: roundedHours,
        unitPriceUsd: roundedRate,
        amountCents: toCents(roundedHours * roundedRate),
        workOrderId: wo.id,
      });
    }
    if (wo.partsUsd > 0) {
      lines.push({
        kind: "part",
        description: `Parts — ${wo.number} ${wo.deviceLabel}`,
        quantity: 1,
        unitPriceUsd: wo.partsUsd,
        amountCents: toCents(wo.partsUsd),
        workOrderId: wo.id,
      });
    }
  }

  // Contract fee lines: amounts always from the server's engine.
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("fee_") || value !== "on") continue;
    const fee = feeByKey.get(key.slice(4));
    if (!fee) continue;
    const feeAmount = Number(fee.periodicFeeUsd);
    lines.push({
      kind: "contract_fee",
      description: `Maintenance ${fee.periodStart} → ${fee.periodEnd} — ${fee.contractNumber} ${fee.deviceLabel}`,
      quantity: 1,
      unitPriceUsd: feeAmount,
      amountCents: toCents(feeAmount),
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
    const roundedQty = Math.round(quantity * 100) / 100;
    const roundedPrice = Math.round(price * 100) / 100;
    lines.push({
      kind: "custom",
      description: description.slice(0, 500),
      quantity: roundedQty,
      unitPriceUsd: roundedPrice,
      amountCents: toCents(roundedQty * roundedPrice),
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

  const totals = computeInvoiceTotals(
    lines.map((l) => l.amountCents),
    taxRatePercent,
  );

  const today = new Date().toISOString().slice(0, 10);

  // Deduplicate work order IDs: a single work order can produce both a labor
  // line and a parts line, but is only updated once in work_orders.
  const billedWoIds = [
    ...new Set(
      lines
        .filter((l) => l.workOrderId)
        .map((l) => l.workOrderId as string),
    ),
  ];

  const feeLines = lines.filter(
    (l) => l.kind === "contract_fee" && l.deviceId && l.periodStart && l.periodEnd,
  );

  let issuedResult: { invoiceId: string; number: string };
  try {
    issuedResult = await db.transaction(async (tx) => {
      // Guard against concurrent double-billing of contract fee periods.
      // Serialize per client using a transaction-scoped advisory lock.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${clientId}))`);

      if (feeLines.length > 0) {
        const existingFees = await tx
          .select({
            deviceId: invoiceLines.deviceId,
            periodStart: invoiceLines.periodStart,
            periodEnd: invoiceLines.periodEnd,
          })
          .from(invoiceLines)
          .innerJoin(invoices, eq(invoiceLines.invoiceId, invoices.id))
          .where(
            and(
              eq(invoiceLines.kind, "contract_fee"),
              ne(invoices.status, "void"),
              inArray(
                invoiceLines.deviceId,
                feeLines.map((l) => l.deviceId as string),
              ),
            ),
          );
        const existingSet = new Set(
          existingFees.map(
            (e) => `${e.deviceId}:${e.periodStart}:${e.periodEnd}`,
          ),
        );
        for (const fl of feeLines) {
          if (existingSet.has(`${fl.deviceId}:${fl.periodStart}:${fl.periodEnd}`)) {
            throw new DomainError(
              "A contract fee period was billed by another invoice at the same time. Nothing was saved; please review and try again.",
            );
          }
        }
      }

      const number = await nextInvoiceNumber(tx);

      const [created] = await tx
        .insert(invoices)
        .values({
          number,
          clientId,
          contractId: lines.find((l) => l.contractId)?.contractId ?? null,
          status: "issued",
          issueDate: today,
          dueDate: dueDate || null,
          subtotalUsd: totals.subtotalUsd,
          taxRatePercent: taxRatePercent.toFixed(2),
          taxUsd: totals.taxUsd,
          totalUsd: totals.totalUsd,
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
          amountUsd: (l.amountCents / 100).toFixed(2),
          workOrderId: l.workOrderId ?? null,
          deviceId: l.deviceId ?? null,
          periodStart: l.periodStart ?? null,
          periodEnd: l.periodEnd ?? null,
          position: i,
        })),
      );

      // Claim the work orders atomically: only rows still without an invoice
      // are updated. If another invoice claimed one first, roll everything back.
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
          throw new DomainError(
            "A work order was billed by another invoice at the same time. Nothing was saved; please review and try again.",
          );
        }
      }

      return { invoiceId: created.id, number };
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: user,
    action: "issue",
    entity: "invoices",
    entityId: issuedResult.invoiceId,
    newValues: {
      number: issuedResult.number,
      clientId,
      subtotalUsd: totals.subtotalUsd,
      taxRatePercent,
      totalUsd: totals.totalUsd,
      lines: lines.length,
    },
    ipAddress: await clientIp(),
  });

  revalidatePath("/invoices");
  revalidatePath("/work-orders");
  redirect(`/invoices/${issuedResult.invoiceId}`);
}

export async function markInvoicePaid(id: string): Promise<ActionState> {
  const user = await requirePermission("billing:write");
  if (!isUuid(id)) return { error: "Invalid invoice ID." };

  const updated = await db
    .update(invoices)
    .set({ status: "paid", paidAt: new Date(), updatedAt: new Date() })
    .where(and(eq(invoices.id, id), eq(invoices.status, "issued")))
    .returning({ id: invoices.id });

  if (updated.length === 0) {
    const [existing] = await db
      .select({ status: invoices.status })
      .from(invoices)
      .where(eq(invoices.id, id))
      .limit(1);
    if (!existing) return { error: "Invoice not found." };
    return { error: "Only issued invoices can be marked as paid." };
  }

  await recordAudit({
    actor: user,
    action: "mark_paid",
    entity: "invoices",
    entityId: id,
    oldValues: { status: "issued" },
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
  if (!isUuid(id)) return { error: "Invalid invoice ID." };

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

  try {
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(invoices)
        .set({ status: "void", voidedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(invoices.id, id),
            ne(invoices.status, "void"),
            ne(invoices.status, "paid"),
          ),
        )
        .returning({ id: invoices.id });
      if (updated.length === 0) {
        throw new DomainError("Invoice status changed concurrently. Please refresh.");
      }

      await tx
        .update(workOrders)
        .set({
          invoiceId: null,
          status: sql`case when ${workOrders.status} = 'invoiced' then 'closed' else ${workOrders.status} end`,
          updatedAt: new Date(),
        })
        .where(eq(workOrders.invoiceId, id));
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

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

// ---------------------------------------------------------------------------
// Phase 3: Partial / Full Invoice Payments & Reference Tracking
// ---------------------------------------------------------------------------

const paymentSchema = z.object({
  invoiceId: z.string().uuid(),
  amountUsd: z.coerce.number().positive("Amount must be positive").max(10_000_000),
  method: z.enum(["bank_transfer", "cash", "check", "card", "other"]),
  reference: z.string().trim().max(120).optional().or(z.literal("")),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Payment date is required"),
  note: z.string().trim().max(1000).optional().or(z.literal("")),
});

export async function recordInvoicePayment(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");
  const parsed = paymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid payment" };
  }
  const data = parsed.data;

  const [inv] = await db
    .select()
    .from(invoices)
    .where(eq(invoices.id, data.invoiceId))
    .limit(1);
  if (!inv) return { error: "Invoice not found." };
  if (inv.status === "void") {
    return { error: "Cannot record a payment on a void invoice." };
  }

  let autoMarkedPaid = false;
  try {
    await db.transaction(async (tx) => {
      await tx.insert(invoicePayments).values({
        invoiceId: data.invoiceId,
        amountUsd: data.amountUsd.toFixed(2),
        method: data.method,
        reference: data.reference || null,
        paidOn: data.paidOn,
        note: data.note || null,
        recordedBy: user.id,
      });

      const [{ sum }] = await tx
        .select({
          sum: sql<string>`coalesce(sum(${invoicePayments.amountUsd}), 0)`,
        })
        .from(invoicePayments)
        .where(eq(invoicePayments.invoiceId, data.invoiceId));

      if (Number(sum) >= Number(inv.totalUsd) - 0.005 && inv.status !== "paid") {
        await tx
          .update(invoices)
          .set({ status: "paid", paidAt: new Date(), updatedAt: new Date() })
          .where(eq(invoices.id, data.invoiceId));
        autoMarkedPaid = true;
      }
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "invoice_payments",
    entityId: data.invoiceId,
    newValues: {
      amountUsd: data.amountUsd.toFixed(2),
      method: data.method,
      reference: data.reference || null,
      paidOn: data.paidOn,
      autoMarkedPaid,
    },
    ipAddress: await clientIp(),
  });

  revalidatePath("/invoices");
  revalidatePath(`/invoices/${data.invoiceId}`);
  return {
    success: autoMarkedPaid
      ? "Payment recorded — invoice is now fully paid."
      : "Partial payment recorded.",
  };
}
