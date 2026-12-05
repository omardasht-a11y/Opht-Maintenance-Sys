"use server";

import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { contractDevices, contracts, devices, sites } from "@/db/schema";
import { recordAudit, scrub } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { nextContractNumber } from "@/lib/wo-number";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const contractSchema = z.object({
  clientId: z.string().uuid("Client is required"),
  title: z.string().trim().min(1, "Title is required").max(200),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date is required"),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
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

  const number = await nextContractNumber();
  const [created] = await db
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
      notes: data.notes || null,
    })
    .returning({ id: contracts.id });

  await recordAudit({
    actor: user,
    action: "create",
    entity: "contracts",
    entityId: created.id,
    newValues: { ...scrub(data), number },
    ipAddress: await clientIp(),
  });

  revalidatePath("/contracts");
  return { success: `Contract ${number} created as a draft.` };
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
      notes: data.notes || null,
      updatedAt: new Date(),
    })
    .where(eq(contracts.id, id));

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

  const [before] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, id))
    .limit(1);
  if (!before) return { error: "Contract not found." };
  if (before.status !== "draft") {
    return { error: "Only draft contracts can be activated." };
  }

  const covered = await db
    .select({ id: contractDevices.id })
    .from(contractDevices)
    .where(eq(contractDevices.contractId, id))
    .limit(1);
  if (covered.length === 0) {
    return {
      error: "Add at least one covered device before activating the contract.",
    };
  }

  await db
    .update(contracts)
    .set({ status: "active", updatedAt: new Date() })
    .where(eq(contracts.id, id));

  await recordAudit({
    actor: user,
    action: "activate",
    entity: "contracts",
    entityId: id,
    oldValues: { status: before.status },
    newValues: { status: "active" },
    ipAddress: await clientIp(),
  });

  revalidatePath("/contracts");
  revalidatePath(`/contracts/${id}`);
  return { success: "Contract activated." };
}

export async function terminateContract(id: string): Promise<ActionState> {
  const user = await requirePermission("billing:write");

  const [before] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, id))
    .limit(1);
  if (!before) return { error: "Contract not found." };
  if (before.status !== "active") {
    return { error: "Only active contracts can be terminated." };
  }

  await db
    .update(contracts)
    .set({
      status: "terminated",
      terminatedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(contracts.id, id));

  await recordAudit({
    actor: user,
    action: "terminate",
    entity: "contracts",
    entityId: id,
    oldValues: { status: before.status },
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

  const [existing] = await db
    .select({ id: contractDevices.id })
    .from(contractDevices)
    .where(
      and(
        eq(contractDevices.contractId, data.contractId),
        eq(contractDevices.deviceId, data.deviceId),
      ),
    )
    .limit(1);
  if (existing) {
    return { error: "This device is already covered by the contract." };
  }

  await db.insert(contractDevices).values({
    contractId: data.contractId,
    deviceId: data.deviceId,
    periodicFeeUsd: data.periodicFee.toFixed(2),
  });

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

  const [row] = await db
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
  if (!row) return { error: "Contract device not found." };
  if (row.status === "terminated") {
    return { error: "A terminated contract cannot be changed." };
  }

  await db
    .delete(contractDevices)
    .where(eq(contractDevices.id, contractDeviceId));

  await recordAudit({
    actor: user,
    action: "remove_device",
    entity: "contracts",
    entityId: row.contractId,
    oldValues: { deviceId: row.deviceId },
    ipAddress: await clientIp(),
  });

  revalidatePath(`/contracts/${row.contractId}`);
  return { success: "Device removed from the contract." };
}
