"use server";

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { passwordResetTokens, users } from "@/db/schema";
import { recordAudit } from "@/db/audit";

export type ResetPasswordState = {
  error?: string;
  success?: boolean;
};

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export async function resetPasswordWithToken(
  _prev: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const token = String(formData.get("token") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!token || token.length < 32) {
    return { error: "Invalid or expired reset link." };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match." };
  }

  const now = new Date();
  const tokenHash = sha256(token);

  const [record] = await db
    .select({
      tokenId: passwordResetTokens.id,
      userId: users.id,
      email: users.email,
      role: users.role,
      active: users.active,
    })
    .from(passwordResetTokens)
    .innerJoin(users, eq(passwordResetTokens.userId, users.id))
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, now),
      ),
    )
    .limit(1);

  if (!record || !record.active) {
    return {
      error: "This reset link is invalid or has expired. Please request a new one.",
    };
  }

  const minLen = record.role === "client" ? 8 : 12;
  if (password.length < minLen) {
    return {
      error: `Password must be at least ${minLen} characters.`,
    };
  }
  if (password.length > 100) {
    return { error: "Password is too long (maximum 100 characters)." };
  }

  const passwordHash = await bcrypt.hash(password, 12);

  // Atomically consume the token (prevents replay race) before updating password.
  const consumed = await db
    .update(passwordResetTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResetTokens.id, record.tokenId),
        isNull(passwordResetTokens.usedAt),
      ),
    )
    .returning({ id: passwordResetTokens.id });

  if (consumed.length === 0) {
    return {
      error: "This reset link has already been used. Please request a new one.",
    };
  }

  await db
    .update(users)
    .set({ passwordHash, updatedAt: now })
    .where(eq(users.id, record.userId));

  const ip =
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

  await recordAudit({
    actor: { id: record.userId, email: record.email },
    action: "update",
    entity: "users",
    entityId: record.userId,
    newValues: { passwordReset: true },
    ipAddress: ip,
  });

  return { success: true };
}
