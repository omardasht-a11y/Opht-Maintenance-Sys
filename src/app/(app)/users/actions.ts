"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { and, count, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/db";
import { users } from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { requirePermission } from "@/lib/session";
import { DomainError, mapActionError } from "@/lib/db-errors";
import type { ActionState } from "@/lib/form-state";

async function clientIp(): Promise<string | null> {
  return (
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null
  );
}

const STAFF_ROLES = ["admin", "service_manager", "technician"] as const;

const createStaffSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.string().trim().email("A valid email is required").max(255),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  password: z
    .string()
    .min(12, "Staff passwords must be at least 12 characters")
    .max(100),
  role: z.enum(STAFF_ROLES),
});

export async function createStaffUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requirePermission("users:manage");

  const parsed = createStaffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { name, email, phone, password, role } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const passwordHash = await bcrypt.hash(password, 12);

  let createdId: string;
  try {
    const [created] = await db
      .insert(users)
      .values({
        name,
        email: normalizedEmail,
        phone: phone || null,
        passwordHash,
        role,
        active: true,
        approvalStatus: "approved",
      })
      .returning({ id: users.id });
    createdId = created.id;
  } catch (error) {
    return {
      error: mapActionError(error, {
        unique: "A user with this email address already exists.",
      }),
    };
  }

  await recordAudit({
    actor,
    action: "create",
    entity: "users",
    entityId: createdId,
    newValues: { name, email: normalizedEmail, role, active: true },
    ipAddress: await clientIp(),
  });

  revalidatePath("/users");
  return { success: `Staff user ${normalizedEmail} created.` };
}

const updateRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(STAFF_ROLES),
});

export async function updateStaffRole(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requirePermission("users:manage");

  const parsed = updateRoleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { userId, role } = parsed.data;

  let oldRole: string;
  try {
    oldRole = await db.transaction(async (tx) => {
      const [target] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, userId), ne(users.role, "client")))
        .limit(1);
      if (!target) throw new DomainError("Staff user not found.");
      if (target.role === role) return target.role;

      if (target.role === "admin" && role !== "admin") {
        const [{ total }] = await tx
          .select({ total: count() })
          .from(users)
          .where(and(eq(users.role, "admin"), eq(users.active, true)));
        if (total <= 1) {
          throw new DomainError(
            "Cannot demote the last active administrator.",
          );
        }
      }

      await tx
        .update(users)
        .set({ role, updatedAt: new Date() })
        .where(eq(users.id, userId));

      return target.role;
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor,
    action: "update",
    entity: "users",
    entityId: userId,
    oldValues: { role: oldRole },
    newValues: { role },
    ipAddress: await clientIp(),
  });

  revalidatePath("/users");
  return { success: "Role updated." };
}

const toggleActiveSchema = z.object({
  userId: z.string().uuid(),
  active: z.enum(["true", "false"]).transform((v) => v === "true"),
});

export async function toggleStaffActive(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requirePermission("users:manage");

  const parsed = toggleActiveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { userId, active } = parsed.data;

  if (!active && userId === actor.id) {
    return { error: "You cannot deactivate your own account." };
  }

  let beforeActive: boolean;
  try {
    beforeActive = await db.transaction(async (tx) => {
      const [target] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, userId), ne(users.role, "client")))
        .limit(1);
      if (!target) throw new DomainError("Staff user not found.");

      if (!active && target.role === "admin" && target.active) {
        const [{ total }] = await tx
          .select({ total: count() })
          .from(users)
          .where(and(eq(users.role, "admin"), eq(users.active, true)));
        if (total <= 1) {
          throw new DomainError(
            "Cannot deactivate the last active administrator.",
          );
        }
      }

      await tx
        .update(users)
        .set({ active, updatedAt: new Date() })
        .where(eq(users.id, userId));

      return target.active;
    });
  } catch (error) {
    return { error: mapActionError(error) };
  }

  await recordAudit({
    actor,
    action: "status_change",
    entity: "users",
    entityId: userId,
    oldValues: { active: beforeActive },
    newValues: { active },
    ipAddress: await clientIp(),
  });

  revalidatePath("/users");
  return { success: active ? "User reactivated." : "User deactivated." };
}

const resetPasswordSchema = z.object({
  userId: z.string().uuid(),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .max(100),
});

export async function resetStaffPassword(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requirePermission("users:manage");

  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { userId, password } = parsed.data;

  const [target] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), ne(users.role, "client")))
    .limit(1);
  if (!target) return { error: "Staff user not found." };

  const passwordHash = await bcrypt.hash(password, 12);
  await db
    .update(users)
    .set({ passwordHash, updatedAt: new Date() })
    .where(eq(users.id, userId));

  await recordAudit({
    actor,
    action: "update",
    entity: "users",
    entityId: userId,
    newValues: { passwordReset: true },
    ipAddress: await clientIp(),
  });

  revalidatePath("/users");
  return { success: "Password updated." };
}

const updatePhoneSchema = z.object({
  userId: z.string().uuid(),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
});

export async function updateStaffPhone(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requirePermission("users:manage");
  const parsed = updatePhoneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { userId, phone } = parsed.data;
  await db
    .update(users)
    .set({ phone: phone || null, updatedAt: new Date() })
    .where(and(eq(users.id, userId), ne(users.role, "client")));

  await recordAudit({
    actor,
    action: "update",
    entity: "users",
    entityId: userId,
    newValues: { phone: phone || null },
    ipAddress: await clientIp(),
  });

  revalidatePath("/users");
  return { success: "Phone updated." };
}
