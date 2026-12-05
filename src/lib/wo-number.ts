import { eq, sql } from "drizzle-orm";
import { db, type DbClient } from "@/db";
import { settings } from "@/db/schema";

async function ensureSettingsRow(executor: DbClient): Promise<void> {
  await executor
    .insert(settings)
    .values({ id: "default" })
    .onConflictDoNothing({ target: settings.id });
}

/**
 * Sequential, race-safe work order number. Accepts an optional transaction
 * executor so rollbacks never burn a sequence number.
 */
export async function nextWorkOrderNumber(
  executor: DbClient = db,
): Promise<string> {
  await ensureSettingsRow(executor);
  const [row] = await executor
    .update(settings)
    .set({ workOrderCounter: sql`${settings.workOrderCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.workOrderCounter });
  return `WO-${String(row.counter).padStart(6, "0")}`;
}

/** Sequential contract number, same race-safe pattern. */
export async function nextContractNumber(
  executor: DbClient = db,
): Promise<string> {
  await ensureSettingsRow(executor);
  const [row] = await executor
    .update(settings)
    .set({ contractCounter: sql`${settings.contractCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.contractCounter });
  return `CON-${String(row.counter).padStart(6, "0")}`;
}

/**
 * Sequential invoice number. Drafts carry no number; this runs inside the
 * issue transaction so rollbacks do not burn invoice numbers.
 */
export async function nextInvoiceNumber(
  executor: DbClient = db,
): Promise<string> {
  await ensureSettingsRow(executor);
  const [row] = await executor
    .update(settings)
    .set({ invoiceCounter: sql`${settings.invoiceCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.invoiceCounter });
  return `INV-${String(row.counter).padStart(6, "0")}`;
}

/** Sequential ticket number for client portal tickets. */
export async function nextTicketNumber(
  executor: DbClient = db,
): Promise<string> {
  await ensureSettingsRow(executor);
  const [row] = await executor
    .update(settings)
    .set({ ticketCounter: sql`${settings.ticketCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.ticketCounter });
  return `TKN-${String(row.counter).padStart(6, "0")}`;
}
