import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { getSettings } from "@/lib/settings";

/**
 * Sequential, race-safe work order number. The counter lives on the singleton
 * settings row and is incremented in SQL, so two concurrent creations can
 * never draw the same number.
 */
export async function nextWorkOrderNumber(): Promise<string> {
  await getSettings(); // ensure the singleton row exists
  const [row] = await db
    .update(settings)
    .set({ workOrderCounter: sql`${settings.workOrderCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.workOrderCounter });
  return `WO-${String(row.counter).padStart(6, "0")}`;
}

/** Sequential contract number, same race-safe pattern. */
export async function nextContractNumber(): Promise<string> {
  await getSettings();
  const [row] = await db
    .update(settings)
    .set({ contractCounter: sql`${settings.contractCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.contractCounter });
  return `CON-${String(row.counter).padStart(6, "0")}`;
}

/**
 * Sequential invoice number. Drafts carry no number; this runs once, at
 * issue time, so gaps only occur if an issue is rolled back mid-transaction.
 */
export async function nextInvoiceNumber(): Promise<string> {
  await getSettings();
  const [row] = await db
    .update(settings)
    .set({ invoiceCounter: sql`${settings.invoiceCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.invoiceCounter });
  return `INV-${String(row.counter).padStart(6, "0")}`;
}

/** Sequential ticket number for client portal tickets. */
export async function nextTicketNumber(): Promise<string> {
  await getSettings();
  const [row] = await db
    .update(settings)
    .set({ ticketCounter: sql`${settings.ticketCounter} + 1` })
    .where(eq(settings.id, "default"))
    .returning({ counter: settings.ticketCounter });
  return `TKN-${String(row.counter).padStart(6, "0")}`;
}
