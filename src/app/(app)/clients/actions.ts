"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { clients } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { isUuid } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

const clientSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  contactName: z.string().trim().max(120).optional(),
  email: z
    .string()
    .trim()
    .email("Invalid email")
    .max(255)
    .optional()
    .or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(4000).optional(),
});

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

export async function createClient(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("clients:write");

  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [created] = await db
    .insert(clients)
    .values({
      name: data.name,
      contactName: data.contactName || null,
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || null,
      notes: data.notes || null,
    })
    .returning({ id: clients.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "clients",
    entityId: created.id,
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/clients");
  return { success: `Client "${data.name}" created.` };
}

export async function updateClient(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("clients:write");

  const rawId = formData.get("id");
  if (!isUuid(rawId)) return { error: "Invalid client ID." };
  const id = rawId;
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [before] = await db
    .select()
    .from(clients)
    .where(eq(clients.id, id))
    .limit(1);
  if (!before) return { error: "Client not found." };

  const [after] = await db
    .update(clients)
    .set({
      name: data.name,
      contactName: data.contactName || null,
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || null,
      notes: data.notes || null,
      updatedAt: new Date(),
    })
    .where(eq(clients.id, id))
    .returning({ id: clients.id });
  void after;

  await recordAudit({
    actor: user,
    action: "update",
    entity: "clients",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/clients");
  return { success: "Client updated." };
}
