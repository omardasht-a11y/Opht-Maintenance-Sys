"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import type { ActionState } from "@/lib/form-state";

const settingsSchema = z.object({
  companyName: z.string().trim().max(200).optional(),
  companyAddress: z.string().trim().max(2000).optional(),
  companyEmail: z
    .string()
    .trim()
    .email("Invalid email")
    .max(255)
    .optional()
    .or(z.literal("")),
  companyPhone: z.string().trim().max(40).optional(),
  taxRatePercent: z.coerce
    .number()
    .min(0, "Tax rate cannot be negative")
    .max(100, "Tax rate cannot exceed 100"),
});

export async function updateSettings(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("users:manage");

  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  await getSettings(); // ensure the singleton row exists

  const [before] = await db
    .select()
    .from(settings)
    .where(eq(settings.id, "default"))
    .limit(1);

  await db
    .update(settings)
    .set({
      companyName: data.companyName || null,
      companyAddress: data.companyAddress || null,
      companyEmail: data.companyEmail || null,
      companyPhone: data.companyPhone || null,
      taxRatePercent: data.taxRatePercent.toFixed(2),
      updatedAt: new Date(),
    })
    .where(eq(settings.id, "default"));

  await recordAudit({
    actor: user,
    action: "update",
    entity: "settings",
    entityId: "default",
    oldValues: scrub(before),
    newValues: scrub(data),
  });

  revalidatePath("/settings");
  return { success: "Settings saved." };
}
