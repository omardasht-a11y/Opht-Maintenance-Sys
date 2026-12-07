"use server";

import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  deviceCategoryEnum,
  deviceModels,
  deviceOwnershipEnum,
  deviceRiskClassEnum,
  devices,
  deviceStatusEnum,
  sites,
} from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePortalUser } from "@/lib/session";
import { mapActionError, optionalIsoDateSchema } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    z.enum(values).nullable(),
  );

const portalDeviceSchema = z
  .object({
    modelMode: z.enum(["existing", "custom"]).default("existing"),
    modelId: z.string().optional(),
    manufacturer: z.string().trim().max(120).optional(),
    modelName: z.string().trim().max(120).optional(),
    category: z.enum(deviceCategoryEnum.enumValues).optional(),
    siteId: z.string().optional(),
    newSiteName: z.string().trim().max(200).optional(),
    serialNumber: z.string().trim().min(1, "Serial number is required").max(120),
    assetTag: z.string().trim().max(80).optional(),
    udi: z.string().trim().max(120).optional(),
    softwareVersion: z.string().trim().max(80).optional(),
    status: z.enum(deviceStatusEnum.enumValues).default("in_service"),
    department: z.string().trim().max(120).optional(),
    roomLocation: z.string().trim().max(120).optional(),
    riskClass: optionalEnum(deviceRiskClassEnum.enumValues),
    ownershipType: optionalEnum(deviceOwnershipEnum.enumValues),
    supplierVendor: z.string().trim().max(160).optional(),
    purchaseDate: optionalIsoDateSchema,
    installationDate: optionalIsoDateSchema,
    warrantyUntil: optionalIsoDateSchema,
    endOfSupportDate: optionalIsoDateSchema,
    notes: z.string().trim().max(4000).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.modelMode === "existing") {
      if (!val.modelId || !z.string().uuid().safeParse(val.modelId).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Please select a device model or switch to adding a new model.",
        });
      }
    } else {
      if (!val.manufacturer || val.manufacturer.length < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Manufacturer is required for a new model.",
        });
      }
      if (!val.modelName || val.modelName.length < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Model name is required for a new model.",
        });
      }
    }
  });

async function clientIp(): Promise<string | null> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

export async function createPortalDevice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePortalUser();

  const parsed = portalDeviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }
  const data = parsed.data;
  const ip = await clientIp();

  try {
    const result = await db.transaction(async (tx) => {
      // 1. Resolve site strictly scoped to this client organization
      let resolvedSiteId: string | null = null;
      if (data.siteId && z.string().uuid().safeParse(data.siteId).success) {
        const [ownedSite] = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(
            and(eq(sites.id, data.siteId), eq(sites.clientId, user.clientId)),
          )
          .limit(1);
        if (!ownedSite) {
          throw new Error("SITE_NOT_OWNED");
        }
        resolvedSiteId = ownedSite.id;
      } else {
        const siteName = data.newSiteName || "Main Clinic";
        const [existingSite] = await tx
          .select({ id: sites.id })
          .from(sites)
          .where(eq(sites.clientId, user.clientId))
          .limit(1);
        if (existingSite) {
          resolvedSiteId = existingSite.id;
        } else {
          const [createdSite] = await tx
            .insert(sites)
            .values({ clientId: user.clientId, name: siteName })
            .returning({ id: sites.id });
          resolvedSiteId = createdSite.id;
        }
      }

      // 2. Resolve or create device model in the shared catalog
      let resolvedModelId: string;
      if (data.modelMode === "existing" && data.modelId) {
        resolvedModelId = data.modelId;
      } else {
        const mfg = data.manufacturer!.trim();
        const mdl = data.modelName!.trim();
        const [existingModel] = await tx
          .select({ id: deviceModels.id })
          .from(deviceModels)
          .where(
            and(
              sql`lower(${deviceModels.manufacturer}) = lower(${mfg})`,
              sql`lower(${deviceModels.model}) = lower(${mdl})`,
            ),
          )
          .limit(1);

        if (existingModel) {
          resolvedModelId = existingModel.id;
        } else {
          const [createdModel] = await tx
            .insert(deviceModels)
            .values({
              manufacturer: mfg,
              model: mdl,
              category: data.category ?? "other",
            })
            .returning({ id: deviceModels.id });
          resolvedModelId = createdModel.id;
        }
      }

      // 3. Insert device (immediately visible to both client portal & staff app)
      const [created] = await tx
        .insert(devices)
        .values({
          modelId: resolvedModelId,
          siteId: resolvedSiteId,
          serialNumber: data.serialNumber,
          assetTag: data.assetTag || null,
          udi: data.udi || null,
          softwareVersion: data.softwareVersion || null,
          status: data.status,
          department: data.department || null,
          roomLocation: data.roomLocation || null,
          riskClass: data.riskClass,
          ownershipType: data.ownershipType,
          supplierVendor: data.supplierVendor || null,
          purchaseDate: data.purchaseDate || null,
          installationDate: data.installationDate || null,
          warrantyUntil: data.warrantyUntil || null,
          endOfSupportDate: data.endOfSupportDate || null,
          notes: data.notes || null,
        })
        .returning({ id: devices.id });

      return {
        id: created.id,
        modelId: resolvedModelId,
        siteId: resolvedSiteId,
      };
    });

    await recordAudit({
      actor: user,
      action: "create",
      entity: "devices",
      entityId: result.id,
      newValues: scrub({
        clientId: user.clientId,
        modelId: result.modelId,
        siteId: result.siteId,
        serialNumber: data.serialNumber,
        assetTag: data.assetTag || null,
        udi: data.udi || null,
        softwareVersion: data.softwareVersion || null,
        status: data.status,
        department: data.department || null,
        roomLocation: data.roomLocation || null,
        riskClass: data.riskClass,
        ownershipType: data.ownershipType,
        supplierVendor: data.supplierVendor || null,
        purchaseDate: data.purchaseDate || null,
        installationDate: data.installationDate || null,
        warrantyUntil: data.warrantyUntil || null,
        endOfSupportDate: data.endOfSupportDate || null,
        notes: data.notes || null,
      }),
      ipAddress: ip,
    });

    revalidatePath("/portal/devices");
    revalidatePath("/portal");
    revalidatePath("/devices");
    revalidatePath("/clients");

    return {
      success: "Device registered and shared with your maintenance team.",
    };
  } catch (error) {
    if (error instanceof Error && error.message === "SITE_NOT_OWNED") {
      return { error: "Selected site does not belong to your organization." };
    }
    return {
      error: mapActionError(error, {
        unique:
          "A device with this serial number is already registered for this model.",
        foreignKey: "Selected device model or site does not exist.",
      }),
    };
  }
}
