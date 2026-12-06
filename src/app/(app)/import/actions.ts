"use server";

import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  clients,
  deviceModels,
  devices,
  sites,
  deviceCategoryEnum,
} from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { parseCsv, headerIndex, cell } from "@/lib/csv";
import { IMPORT_TEMPLATES } from "@/lib/import-templates";
import type { ActionState } from "@/lib/form-state";

type ImportEntity = "clients" | "sites" | "device_models" | "devices";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
  .optional();

async function clientIp(): Promise<string | null> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

async function findOrCreateClient(name: string) {
  const [existing] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.name, name))
    .limit(1);
  if (existing) return existing.id;

  const [created] = await db
    .insert(clients)
    .values({ name })
    .returning({ id: clients.id });
  return created.id;
}

async function findOrCreateSite(clientId: string, name: string) {
  const [existing] = await db
    .select({ id: sites.id })
    .from(sites)
    .where(and(eq(sites.clientId, clientId), eq(sites.name, name)))
    .limit(1);
  if (existing) return existing.id;

  const [created] = await db
    .insert(sites)
    .values({ clientId, name })
    .returning({ id: sites.id });
  return created.id;
}

async function findOrCreateDeviceModel(
  manufacturer: string,
  model: string,
  category: (typeof deviceCategoryEnum.enumValues)[number],
) {
  const [existing] = await db
    .select({ id: deviceModels.id })
    .from(deviceModels)
    .where(
      and(
        eq(deviceModels.manufacturer, manufacturer),
        eq(deviceModels.model, model),
      ),
    )
    .limit(1);
  if (existing) return existing.id;

  const [created] = await db
    .insert(deviceModels)
    .values({ manufacturer, model, category })
    .returning({ id: deviceModels.id });
  return created.id;
}

const MAX_IMPORT_ROWS = 2000;

export async function importCsv(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const entity = formData.get("entity") as ImportEntity | null;
  const file = formData.get("file") as File | null;

  if (!entity || !(entity in IMPORT_TEMPLATES)) {
    return { error: "Choose what you are importing." };
  }

  const requiredPerm =
    entity === "clients"
      ? "clients:write"
      : entity === "sites"
        ? "sites:write"
        : "devices:write";
  const user = await requirePermission(requiredPerm);

  if (!file || file.size === 0) {
    return { error: "Choose a CSV file." };
  }
  if (file.size > 2 * 1024 * 1024) {
    return { error: "File too large (max 2 MB)." };
  }

  const rows = parseCsv(await file.text());
  if (rows.length < 2) {
    return { error: "The file needs a header row and at least one data row." };
  }
  if (rows.length - 1 > MAX_IMPORT_ROWS) {
    return {
      error: `Too many rows (${rows.length - 1}). Split into files of at most ${MAX_IMPORT_ROWS} rows.`,
    };
  }

  const headersRow = rows[0];
  const dataRows = rows.slice(1);
  const errors: string[] = [];
  let imported = 0;

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const rowLabel = `Row ${i + 2}`;
    const get = (name: string) => cell(row, headerIndex(headersRow, name));

    try {
      if (entity === "clients") {
        const data = z
          .object({
            name: z.string().trim().min(1).max(200),
            contactName: z.string().trim().max(120).optional(),
            email: z.string().trim().email().max(255).optional(),
            phone: z.string().trim().max(40).optional(),
            address: z.string().trim().max(2000).optional(),
            notes: z.string().trim().max(4000).optional(),
          })
          .parse({
            name: get("name"),
            contactName: get("contact_name"),
            email: get("email"),
            phone: get("phone"),
            address: get("address"),
            notes: get("notes"),
          });

        const [created] = await db
          .insert(clients)
          .values({
            name: data.name,
            contactName: data.contactName ?? null,
            email: data.email ?? null,
            phone: data.phone ?? null,
            address: data.address ?? null,
            notes: data.notes ?? null,
          })
          .returning({ id: clients.id });

        await recordAudit({
          actor: user,
          action: "create",
          entity: "clients",
          entityId: created.id,
          newValues: scrub(data),
          source: "system",
          ipAddress: await clientIp(),
        });
      } else if (entity === "sites") {
        const data = z
          .object({
            clientName: z.string().trim().min(1).max(200),
            siteName: z.string().trim().min(1).max(200),
            address: z.string().trim().max(2000).optional(),
            city: z.string().trim().max(120).optional(),
            country: z.string().trim().max(120).optional(),
            phone: z.string().trim().max(40).optional(),
          })
          .parse({
            clientName: get("client_name"),
            siteName: get("site_name"),
            address: get("address"),
            city: get("city"),
            country: get("country"),
            phone: get("phone"),
          });

        const clientId = await findOrCreateClient(data.clientName);
        const siteId = await findOrCreateSite(clientId, data.siteName);
        await db
          .update(sites)
          .set({
            address: data.address ?? null,
            city: data.city ?? null,
            country: data.country ?? null,
            phone: data.phone ?? null,
            updatedAt: new Date(),
          })
          .where(eq(sites.id, siteId));

        await recordAudit({
          actor: user,
          action: "create",
          entity: "sites",
          entityId: siteId,
          newValues: scrub(data),
          source: "system",
          ipAddress: await clientIp(),
        });
      } else if (entity === "device_models") {
        const data = z
          .object({
            manufacturer: z.string().trim().min(1).max(120),
            model: z.string().trim().min(1).max(120),
            category: z.enum(deviceCategoryEnum.enumValues).default("other"),
            notes: z.string().trim().max(4000).optional(),
          })
          .parse({
            manufacturer: get("manufacturer"),
            model: get("model"),
            category: get("category") ?? "other",
            notes: get("notes"),
          });

        const modelId = await findOrCreateDeviceModel(
          data.manufacturer,
          data.model,
          data.category,
        );
        await db
          .update(deviceModels)
          .set({ notes: data.notes ?? null, updatedAt: new Date() })
          .where(eq(deviceModels.id, modelId));

        await recordAudit({
          actor: user,
          action: "create",
          entity: "device_models",
          entityId: modelId,
          newValues: scrub(data),
          source: "system",
          ipAddress: await clientIp(),
        });
      } else {
        const data = z
          .object({
            manufacturer: z.string().trim().min(1).max(120),
            model: z.string().trim().min(1).max(120),
            category: z.enum(deviceCategoryEnum.enumValues).default("other"),
            serialNumber: z.string().trim().min(1).max(120),
            clientName: z.string().trim().min(1).max(200),
            siteName: z.string().trim().min(1).max(200),
            installationDate: dateString,
            warrantyUntil: dateString,
            notes: z.string().trim().max(4000).optional(),
          })
          .parse({
            manufacturer: get("manufacturer"),
            model: get("model"),
            category: get("category") ?? "other",
            serialNumber: get("serial_number"),
            clientName: get("client_name"),
            siteName: get("site_name"),
            installationDate: get("installation_date"),
            warrantyUntil: get("warranty_until"),
            notes: get("notes"),
          });

        const clientId = await findOrCreateClient(data.clientName);
        const siteId = await findOrCreateSite(clientId, data.siteName);
        const modelId = await findOrCreateDeviceModel(
          data.manufacturer,
          data.model,
          data.category,
        );

        const [existingDevice] = await db
          .select({ id: devices.id })
          .from(devices)
          .where(
            and(
              eq(devices.modelId, modelId),
              eq(devices.serialNumber, data.serialNumber),
            ),
          )
          .limit(1);
        if (existingDevice) {
          errors.push(
            `${rowLabel}: device ${data.manufacturer} ${data.model} serial ${data.serialNumber} already exists, skipped.`,
          );
          continue;
        }

        const [created] = await db
          .insert(devices)
          .values({
            modelId,
            siteId,
            serialNumber: data.serialNumber,
            installationDate: data.installationDate ?? null,
            warrantyUntil: data.warrantyUntil ?? null,
            notes: data.notes ?? null,
          })
          .returning({ id: devices.id });

        await recordAudit({
          actor: user,
          action: "create",
          entity: "devices",
          entityId: created.id,
          newValues: scrub(data),
          source: "system",
          ipAddress: await clientIp(),
        });
      }

      imported++;
    } catch (error) {
      if (error instanceof z.ZodError) {
        errors.push(`${rowLabel}: ${error.issues[0]?.message ?? "invalid row"}`);
      } else {
        errors.push(`${rowLabel}: import failed`);
      }
    }
  }

  revalidatePath("/clients");
  revalidatePath("/sites");
  revalidatePath("/device-models");
  revalidatePath("/devices");

  const summary = `Imported ${imported} of ${dataRows.length} rows as ${entity.replace("_", " ")}.`;
  if (errors.length > 0) {
    return {
      success: summary,
      error: `Row problems (${errors.length}): ${errors.slice(0, 10).join(" | ")}`,
    };
  }
  return { success: summary };
}
