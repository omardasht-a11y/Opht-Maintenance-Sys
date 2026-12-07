"use server";

import { z } from "zod";
import { eq, and, count } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { contractDevices, contracts, devices, sites } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { nextContractNumber } from "@/lib/wo-number";
import {
  DomainError,
  isoDateSchema,
  isUuid,
  mapActionError,
  optionalIsoDateSchema,
} from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const contractSchema = z.object({
  clientId: z.string().uuid("Client is required"),
  title: z.string().trim().min(1, "Title is required").max(200),
  startDate: isoDateSchema,
  endDate: optionalIsoDateSchema,
  billingIntervalMonths: z.coerce
    .number()
    .int("Whole months only")
    .min(1, "At least 1 month")
    .max(60),
  defaultPeriodicFee: z.coerce.number().min(0).max(1_000_000),
  laborRate: z.coerce
    .number()
    .min(0)
    .max(100_000)
    .optional()
    .or(z.literal("")),
  coverageTier: z
    .enum(["pm_only", "labor_pm", "comprehensive"])
    .default("pm_only"),
  slaResponseHours: z.coerce.number().int().min(1).max(720).default(24),
  slaResolutionHours: z.coerce.number().int().min(1).max(2160).default(72),
  notes: z.string().trim().max(2000).optional(),
});

export async function createContract(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const parsed = contractSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  if (data.endDate && data.endDate < data.startDate) {
    return { error: "End date cannot be before the start date." };
  }

  let created: { id: string; number: string };
  try {
    created = await db.transaction(async (tx) => {
      const number = await nextContractNumber(tx);
      const [row] = await tx
        .insert(contracts)
        .values({
          number,
          clientId: data.clientId,
          title: data.title,
          status: "draft",
          startDate: data.startDate,
          endDate: data.endDate || null,
          billingIntervalMonths: data.billingIntervalMonths,
          defaultPeriodicFeeUsd: data.defaultPeriodicFee.toFixed(2),
          laborRateUsd:
            data.laborRate === "" || data.laborRate === undefined
              ? null
              : data.laborRate.toFixed(2),
          coverageTier: data.coverageTier,
          slaResponseHours: data.slaResponseHours,
          slaResolutionHours: data.slaResolutionHours,
          notes: data.notes || null,
        })
        .returning({ id: contracts.id });
      return { id: row.id, number };
    });
  } catch (error) {
    return {
      error: mapActionError(error, {
        foreignKey: "Selected client does not exist.",
      }),
    };
  }

  await recordAudit({
    actor: user,
    action: "create",
    entity: "contracts",
    entityId: created.id,
    newValues: { ...scrub(data), number: created.number },
    ipAddress: await clientIp(),
  });

  revalidatePath("/contracts");
  return { success: `Contract ${created.number} created as a draft.` };
}

const updateSchema = contractSchema.extend({ id: z.string().uuid() });

export async function updateContract(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { id, ...data } = parsed.data;

  const [before] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, id))
    .limit(1);
  if (!before) return { error: "Contract not found." };
  if (before.status === "terminated") {
    return { error: "A terminated contract cannot be edited." };
  }

  if (data.endDate && data.endDate < data.startDate) {
    return { error: "End date cannot be before the start date." };
  }

  // Prevent changing the client when covered devices are already attached.
  if (data.clientId !== before.clientId) {
    const [attached] = await db
      .select({ id: contractDevices.id })
      .from(contractDevices)
      .where(eq(contractDevices.contractId, id))
      .limit(1);
    if (attached) {
      return {
        error:
          "Cannot change the contract client while devices are attached. Remove covered devices first.",
      };
    }
  }

  try {
    await db
      .update(contracts)
      .set({
        clientId: data.clientId,
        title: data.title,
        startDate: data.startDate,
        endDate: data.endDate || null,
        billingIntervalMonths: data.billingIntervalMonths,
        defaultPeriodicFeeUsd: data.defaultPeriodicFee.toFixed(2),
        laborRateUsd:
          data.laborRate === "" || data.laborRate === undefined
            ? null
            : data.laborRate.toFixed(2),
        coverageTier: data.coverageTier,
        slaResponseHours: data.slaResponseHours,
        slaResolutionHours: data.slaResolutionHours,
        notes: data.notes || null,
        updatedAt: new Date(),
      })
      .where(eq(contracts.id, id));
  } catch (error) {
    return {
      error: mapActionError(error, {
        foreignKey: "Selected client does not exist.",
      }),
    };
  }

  await recordAudit({
    actor: user,
    action: "update",
    entity: "contracts",
    entityId: id,
    oldValues: scrub(before),
    newValues: scrub(data),
    ipAddress: await clientIp(),
  });

  revalidatePath("/contracts");
  revalidatePath(`/contracts/${id}`);
  revalidatePath(`/contracts/${id}/edit`);
  return { success: "Contract saved." };
}

export async function activateContract(id: string): Promise<ActionState> {
  const user = await requirePermission("billing:write");
  if (!isUuid(id)) return { error: "Invalid contract ID." };

  try {
    await db.transaction(async (tx) => {
      const [before] = await tx
        .select({ status: contracts.status })
        .from(contracts)
        .where(eq(contracts.id, id))
        .limit(1);
      if (!before) throw new DomainError("Contract not found.");
      if (before.status !== "draft") {
        throw new DomainError("Only draft contracts can be activated.");
      }

      const covered = await tx
        .select({ id: contractDevices.id })
        .from(contractDevices)
        .where(eq(contractDevices.contractId, id))
        .limit(1);
      if (covered.length === 0) {
        throw new DomainError(
          "Add at least one covered device before activating the contract.",
        );
      }

      const updated = await tx
        .update(contracts)
        .set({ status: "active", updatedAt: new Date() })
        .where(and(eq(contracts.id, id), eq(contracts.status, "draft")))
        .returning({ id: contracts.id });
      if (updated.length === 0) {
        throw new DomainError("Contract status changed concurrently.");
      }
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: user,
    action: "activate",
    entity: "contracts",
    entityId: id,
    oldValues: { status: "draft" },
    newValues: { status: "active" },
    ipAddress: await clientIp(),
  });

  revalidatePath("/contracts");
  revalidatePath(`/contracts/${id}`);
  return { success: "Contract activated." };
}

export async function terminateContract(id: string): Promise<ActionState> {
  const user = await requirePermission("billing:write");
  if (!isUuid(id)) return { error: "Invalid contract ID." };

  const updated = await db
    .update(contracts)
    .set({
      status: "terminated",
      terminatedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(eq(contracts.id, id), eq(contracts.status, "active")))
    .returning({ id: contracts.id });

  if (updated.length === 0) {
    const [existing] = await db
      .select({ status: contracts.status })
      .from(contracts)
      .where(eq(contracts.id, id))
      .limit(1);
    if (!existing) return { error: "Contract not found." };
    return { error: "Only active contracts can be terminated." };
  }

  await recordAudit({
    actor: user,
    action: "terminate",
    entity: "contracts",
    entityId: id,
    oldValues: { status: "active" },
    newValues: { status: "terminated" },
    ipAddress: await clientIp(),
  });

  revalidatePath("/contracts");
  revalidatePath(`/contracts/${id}`);
  return { success: "Contract terminated." };
}

const addDeviceSchema = z.object({
  contractId: z.string().uuid(),
  deviceId: z.string().uuid("Device is required"),
  periodicFee: z.coerce.number().min(0).max(1_000_000),
});

export async function addContractDevice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const parsed = addDeviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, data.contractId))
    .limit(1);
  if (!contract) return { error: "Contract not found." };
  if (contract.status === "terminated") {
    return { error: "A terminated contract cannot take new devices." };
  }

  // The device must belong to the contract's client.
  const [device] = await db
    .select({ id: devices.id })
    .from(devices)
    .innerJoin(sites, eq(devices.siteId, sites.id))
    .where(and(eq(devices.id, data.deviceId), eq(sites.clientId, contract.clientId)))
    .limit(1);
  if (!device) {
    return { error: "That device does not belong to this contract's client." };
  }

  try {
    await db.insert(contractDevices).values({
      contractId: data.contractId,
      deviceId: data.deviceId,
      periodicFeeUsd: data.periodicFee.toFixed(2),
    });
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "This device is already covered by the contract.",
      }),
    };
  }

  await recordAudit({
    actor: user,
    action: "add_device",
    entity: "contracts",
    entityId: data.contractId,
    newValues: {
      deviceId: data.deviceId,
      periodicFeeUsd: data.periodicFee.toFixed(2),
    },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/contracts/${data.contractId}`);
  return { success: "Device added to the contract." };
}

export async function removeContractDevice(
  contractDeviceId: string,
): Promise<ActionState> {
  const user = await requirePermission("billing:write");
  if (!isUuid(contractDeviceId)) return { error: "Invalid contract device ID." };

  let removed: { contractId: string; deviceId: string };
  try {
    removed = await db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          id: contractDevices.id,
          contractId: contractDevices.contractId,
          deviceId: contractDevices.deviceId,
          status: contracts.status,
        })
        .from(contractDevices)
        .innerJoin(contracts, eq(contractDevices.contractId, contracts.id))
        .where(eq(contractDevices.id, contractDeviceId))
        .limit(1);
      if (!row) throw new DomainError("Contract device not found.");
      if (row.status === "terminated") {
        throw new DomainError("A terminated contract cannot be changed.");
      }

      if (row.status === "active") {
        const [{ total }] = await tx
          .select({ total: count() })
          .from(contractDevices)
          .where(eq(contractDevices.contractId, row.contractId));
        if (total <= 1) {
          throw new DomainError(
            "An active contract must keep at least one covered device. Terminate the contract instead.",
          );
        }
      }

      await tx
        .delete(contractDevices)
        .where(eq(contractDevices.id, contractDeviceId));

      return { contractId: row.contractId, deviceId: row.deviceId };
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor: user,
    action: "remove_device",
    entity: "contracts",
    entityId: removed.contractId,
    oldValues: { deviceId: removed.deviceId },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/contracts/${removed.contractId}`);
  return { success: "Device removed from the contract." };
}
