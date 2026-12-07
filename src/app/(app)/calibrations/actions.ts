"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import {
  calibrationRecords,
  devices,
  referenceStandards,
  type CalibrationMeasuredValue,
} from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const measuredValueSchema = z.object({
  parameter: z.string().trim().min(1, "Parameter is required").max(200),
  measured: z.string().trim().min(1, "Measured value is required").max(100),
  asFound: z.string().trim().max(100).optional(),
  asLeft: z.string().trim().max(100).optional(),
  expected: z.string().trim().max(100).optional(),
  tolerance: z.string().trim().max(100).optional(),
});

const valuesSchema = z
  .array(measuredValueSchema)
  .min(1, "Record at least one measured value")
  .max(50);

function parseValues(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false as const, error: "Measured values are required" };
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return { ok: false as const, error: "Measured values could not be read" };
  }
  const parsed = valuesSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid measured values",
    };
  }
  return { ok: true as const, values: parsed.data };
}

const baseSchema = z.object({
  deviceId: z.string().uuid("Choose a device"),
  referenceStandardId: z.string().uuid("Choose a reference standard"),
  workOrderId: z.string().uuid().optional().or(z.literal("")),
  result: z.enum(["pass", "fail"]),
  performedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Performance date is required"),
  nextDueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Next due must be a date")
    .optional()
    .or(z.literal("")),
  ambientTempC: z.string().trim().optional().or(z.literal("")),
  relativeHumidityPct: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().max(4000).optional(),
});

/**
 * The traceability rule: a calibration performed against a reference standard
 * whose certificate had already expired cannot be recorded as passed.
 */
function standardExpiredAt(standard: { certificateExpiry: string }, performedAt: string): boolean {
  return standard.certificateExpiry < performedAt;
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

export async function createCalibration(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const fields = baseSchema.safeParse(Object.fromEntries(formData));
  if (!fields.success) {
    return { error: fields.error.issues[0]?.message ?? "Invalid input" };
  }
  const values = parseValues(formData.get("measuredValues"));
  if (!values.ok) return { error: values.error };
  const data = fields.data;

  const [device] = await db
    .select({ id: devices.id })
    .from(devices)
    .where(eq(devices.id, data.deviceId))
    .limit(1);
  if (!device) return { error: "Device not found." };

  const [standard] = await db
    .select()
    .from(referenceStandards)
    .where(eq(referenceStandards.id, data.referenceStandardId))
    .limit(1);
  if (!standard) return { error: "Reference standard not found." };

  if (
    data.result === "pass" &&
    standardExpiredAt(standard, data.performedAt)
  ) {
    return {
      error: `Cannot record a pass: the certificate of "${standard.name}" expired on ${standard.certificateExpiry}, before the calibration date. Renew the standard's certificate or record the calibration as failed.`,
    };
  }

  const [created] = await db
    .insert(calibrationRecords)
    .values({
      deviceId: data.deviceId,
      workOrderId: data.workOrderId || null,
      referenceStandardId: standard.id,
      measuredValues: values.values as CalibrationMeasuredValue[],
      result: data.result,
      performedAt: data.performedAt,
      performedByUserId: user.id,
      standardCertificateNumber: standard.certificateNumber,
      standardCertificateExpiry: standard.certificateExpiry,
      nextDueDate: data.nextDueDate || null,
      ambientTempC:
        data.ambientTempC && Number.isFinite(Number(data.ambientTempC))
          ? Number(data.ambientTempC).toFixed(2)
          : null,
      relativeHumidityPct:
        data.relativeHumidityPct &&
        Number.isFinite(Number(data.relativeHumidityPct))
          ? Number(data.relativeHumidityPct).toFixed(2)
          : null,
      notes: data.notes || null,
    })
    .returning({ id: calibrationRecords.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "calibration_records",
    entityId: created.id,
    newValues: {
      deviceId: data.deviceId,
      referenceStandardId: standard.id,
      result: data.result,
      performedAt: data.performedAt,
      valueCount: values.values.length,
    },
    ipAddress: await clientIp(),
  });

  revalidatePath("/calibrations");
  return { success: "Calibration recorded." };
}

// ---------------------------------------------------------------------------
// Update (audit-logged; the traceability snapshot follows the chosen standard)
// ---------------------------------------------------------------------------

const updateSchema = baseSchema.extend({ id: z.string().uuid() });

export async function updateCalibration(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("devices:write");

  const fields = updateSchema.safeParse(Object.fromEntries(formData));
  if (!fields.success) {
    return { error: fields.error.issues[0]?.message ?? "Invalid input" };
  }
  const values = parseValues(formData.get("measuredValues"));
  if (!values.ok) return { error: values.error };
  const { id, ...data } = fields.data;

  const [before] = await db
    .select()
    .from(calibrationRecords)
    .where(eq(calibrationRecords.id, id))
    .limit(1);
  if (!before) return { error: "Calibration record not found." };

  const [standard] = await db
    .select()
    .from(referenceStandards)
    .where(eq(referenceStandards.id, data.referenceStandardId))
    .limit(1);
  if (!standard) return { error: "Reference standard not found." };

  if (
    data.result === "pass" &&
    standardExpiredAt(standard, data.performedAt)
  ) {
    return {
      error: `Cannot record a pass: the certificate of "${standard.name}" expired on ${standard.certificateExpiry}, before the calibration date.`,
    };
  }

  await db
    .update(calibrationRecords)
    .set({
      deviceId: data.deviceId,
      workOrderId: data.workOrderId || null,
      referenceStandardId: standard.id,
      measuredValues: values.values as CalibrationMeasuredValue[],
      result: data.result,
      performedAt: data.performedAt,
      standardCertificateNumber: standard.certificateNumber,
      standardCertificateExpiry: standard.certificateExpiry,
      nextDueDate: data.nextDueDate || null,
      ambientTempC:
        data.ambientTempC && Number.isFinite(Number(data.ambientTempC))
          ? Number(data.ambientTempC).toFixed(2)
          : null,
      relativeHumidityPct:
        data.relativeHumidityPct &&
        Number.isFinite(Number(data.relativeHumidityPct))
          ? Number(data.relativeHumidityPct).toFixed(2)
          : null,
      notes: data.notes || null,
      updatedAt: new Date(),
    })
    .where(eq(calibrationRecords.id, id));

  await recordAudit({
    actor: user,
    action: "update",
    entity: "calibration_records",
    entityId: id,
    oldValues: {
      result: before.result,
      referenceStandardId: before.referenceStandardId,
      performedAt: before.performedAt,
    },
    newValues: {
      result: data.result,
      referenceStandardId: standard.id,
      performedAt: data.performedAt,
      valueCount: values.values.length,
    },
    ipAddress: await clientIp(),
  });

  revalidatePath("/calibrations");
  revalidatePath(`/calibrations/${id}/edit`);
  return { success: "Calibration saved." };
}
