"use server";

import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  devices,
  repairQuotes,
  sites,
  type RepairQuoteItem,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const itemSchema = z.object({
  description: z.string().trim().min(1, "Item description is required").max(400),
  qty: z.coerce.number().positive("Quantity must be positive").max(10_000),
  unitPriceUsd: z.coerce.number().min(0).max(1_000_000),
});

const createQuoteSchema = z.object({
  deviceId: z.string().uuid("Select a device"),
  title: z.string().trim().min(2, "Title is required").max(200),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  notes: z.string().trim().max(4000).optional(),
});

export async function createRepairQuote(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const parsed = createQuoteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  let items: RepairQuoteItem[] = [];
  try {
    const raw = formData.get("items");
    const arr = JSON.parse(typeof raw === "string" ? raw : "[]");
    const parsedItems = z.array(itemSchema).min(1, "Add at least one line item").max(50).safeParse(arr);
    if (!parsedItems.success) {
      return { error: parsedItems.error.issues[0]?.message ?? "Invalid items" };
    }
    items = parsedItems.data;
  } catch {
    return { error: "Could not read quote items." };
  }

  const [dev] = await db
    .select({ id: devices.id, clientId: sites.clientId })
    .from(devices)
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(eq(devices.id, parsed.data.deviceId))
    .limit(1);
  if (!dev) return { error: "Device not found." };

  const settings = await getSettings();
  const taxRate = Number(settings.taxRatePercent ?? "0");
  const subtotal = Math.round(
    items.reduce((s, i) => s + i.qty * i.unitPriceUsd, 0) * 100,
  ) / 100;
  const tax = Math.round(((subtotal * taxRate) / 100) * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;

  let quoteNumber = "";
  try {
    const year = new Date().getUTCFullYear();
    const [{ cnt }] = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(repairQuotes);
    quoteNumber = `QT-${year}-${String(cnt + 1).padStart(4, "0")}`;

    const [created] = await db
      .insert(repairQuotes)
      .values({
        number: quoteNumber,
        clientId: dev.clientId,
        deviceId: dev.id,
        title: parsed.data.title,
        items,
        subtotalUsd: subtotal.toFixed(2),
        taxRatePercent: taxRate.toFixed(2),
        taxUsd: tax.toFixed(2),
        totalUsd: total.toFixed(2),
        status: "sent",
        validUntil: parsed.data.validUntil || null,
        notes: parsed.data.notes || null,
        createdByUserId: user.id,
      })
      .returning({ id: repairQuotes.id });

    await recordAudit({
      actor: user,
      action: "create",
      entity: "repair_quotes",
      entityId: created.id,
      newValues: {
        number: quoteNumber,
        clientId: dev.clientId,
        totalUsd: total.toFixed(2),
      },
      ipAddress: await clientIp(),
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  revalidatePath("/quotes");
  revalidatePath("/portal/quotes");
  redirect("/quotes");
}
