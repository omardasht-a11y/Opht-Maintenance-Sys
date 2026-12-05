"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { sites } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { isUuid, mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

const siteSchema = z.object({
  clientId: z.string().uuid("Choose a client"),
  name: z.string().trim().min(1, "Site name is required").max(200),
  address: z.string().trim().max(2000).optional(),
  city: z.string().trim().max(120).optional(),
  country: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
});

async function clientIp(): Promise<string | null> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

export async function createSite(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("sites:write");

  const parsed = siteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  let createdId: string;
  try {
    const [created] = await db
      .insert(sites)
      .values({
        clientId: data.clientId,
        name: data.name,
        address: data.address || null,
        city: data.city || null,
        country: data.country || null,
        phone: data.phone || null,
      })
      .returning({ id: sites.id });
    createdId = created.id;
  } catch (error) {
    return {
      error: mapActionError(error, { foreignKey: "Selected client does not exist." }),
    };
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "sites",
    entityId: createdId,
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/sites");
  return { success: `Site "${data.name}" created.` };
}

export async function updateSite(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("sites:write");

  const rawId = formData.get("id");
  if (!isUuid(rawId)) return { error: "Invalid site ID." };
  const id = rawId;
  const parsed = siteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [before] = await db
    .select()
    .from(sites)
    .where(eq(sites.id, id))
    .limit(1);
  if (!before) return { error: "Site not found." };

  try {
    await db
      .update(sites)
      .set({
        clientId: data.clientId,
        name: data.name,
        address: data.address || null,
        city: data.city || null,
        country: data.country || null,
        phone: data.phone || null,
        updatedAt: new Date(),
      })
      .where(eq(sites.id, id));
  } catch (error) {
    return {
      error: mapActionError(error, { foreignKey: "Selected client does not exist." }),
    };
  }

  await recordAudit({
    actor: user,
    action: "update",
    entity: "sites",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/sites");
  return { success: "Site updated." };
}
