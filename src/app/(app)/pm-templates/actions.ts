"use server";

import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  pmTemplates,
  pmTemplateItems,
  deviceCategoryEnum,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { DomainError, mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const itemSchema = z.object({
  itemText: z.string().trim().min(1, "Checklist item text is required").max(500),
  required: z.boolean(),
});

const itemsSchema = z
  .array(itemSchema)
  .min(1, "A template needs at least one checklist item")
  .max(100);

function parseItems(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false as const, error: "Checklist items are required" };
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return { ok: false as const, error: "Checklist items could not be read" };
  }
  const parsed = itemsSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid checklist items",
    };
  }
  return { ok: true as const, items: parsed.data };
}

const templateFieldsSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  deviceCategory: z.enum(deviceCategoryEnum.enumValues),
  description: z.string().trim().max(2000).optional(),
});

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createPmTemplate(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const fields = templateFieldsSchema.safeParse(Object.fromEntries(formData));
  if (!fields.success) {
    return { error: fields.error.issues[0]?.message ?? "Invalid input" };
  }
  const items = parseItems(formData.get("items"));
  if (!items.ok) return { error: items.error };

  let createdId: string;
  try {
    createdId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(pmTemplates)
        .values({
          name: fields.data.name,
          deviceCategory: fields.data.deviceCategory,
          description: fields.data.description || null,
          version: 1,
        })
        .returning({ id: pmTemplates.id });

      await tx.insert(pmTemplateItems).values(
        items.items.map((item, index) => ({
          templateId: created.id,
          position: index + 1,
          itemText: item.itemText,
          required: item.required,
        })),
      );
      return created.id;
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "pm_templates",
    entityId: createdId,
    newValues: { ...fields.data, itemCount: items.items.length, version: 1 },
    ipAddress: await clientIp(),
  });

  revalidatePath("/pm-templates");
  return { success: "Template created." };
}

// ---------------------------------------------------------------------------
// Update (document control: every edit bumps the template version)
// ---------------------------------------------------------------------------

const updateSchema = templateFieldsSchema.extend({ id: z.string().uuid() });

export async function updatePmTemplate(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const fields = updateSchema.safeParse(Object.fromEntries(formData));
  if (!fields.success) {
    return { error: fields.error.issues[0]?.message ?? "Invalid input" };
  }
  const items = parseItems(formData.get("items"));
  if (!items.ok) return { error: items.error };
  const { id, ...data } = fields.data;

  const [before] = await db
    .select()
    .from(pmTemplates)
    .where(eq(pmTemplates.id, id))
    .limit(1);
  if (!before) return { error: "Template not found." };

  let newVersion: number;
  try {
    newVersion = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(pmTemplates)
        .set({
          name: data.name,
          deviceCategory: data.deviceCategory,
          description: data.description || null,
          version: sql`${pmTemplates.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(pmTemplates.id, id))
        .returning({ version: pmTemplates.version });
      if (!updated) throw new DomainError("Template not found.");

      await tx
        .delete(pmTemplateItems)
        .where(eq(pmTemplateItems.templateId, id));
      await tx.insert(pmTemplateItems).values(
        items.items.map((item, index) => ({
          templateId: id,
          position: index + 1,
          itemText: item.itemText,
          required: item.required,
        })),
      );
      return updated.version;
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: user,
    action: "update",
    entity: "pm_templates",
    entityId: id,
    oldValues: { name: before.name, version: before.version },
    newValues: {
      name: data.name,
      version: newVersion,
      itemCount: items.items.length,
    },
    ipAddress: await clientIp(),
  });

  revalidatePath("/pm-templates");
  revalidatePath(`/pm-templates/${id}/edit`);
  return { success: `Template saved as version ${newVersion}.` };
}
