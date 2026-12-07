"use server";

import crypto from "node:crypto";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { passwordResetTokens, users } from "@/db/schema";
import { recordAudit } from "@/db/audit";
import { emailConfigured, sendEmail } from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";

export type ForgotPasswordState = {
  error?: string;
  success?: boolean;
  emailSent?: boolean;
  emailConfigured?: boolean;
};

const forgotSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(255),
});

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function resolveAppBaseUrl(): string {
  const configured = process.env.AUTH_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "https://opht-maintenance-sys.vercel.app";
}

export async function requestPasswordReset(
  _prev: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const parsed = forgotSchema.safeParse({
    email: String(formData.get("email") ?? ""),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Please enter a valid email address",
    };
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const hdrs = await headers();
  const ip = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  const ipLimit = checkRateLimit(`pwreset:ip:${ip}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  const emailLimit = checkRateLimit(`pwreset:email:${normalizedEmail}`, {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed || !emailLimit.allowed) {
    return {
      error:
        "Too many reset requests. Please wait a few minutes and try again.",
    };
  }

  const configured = emailConfigured();
  let sent = false;

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      active: users.active,
    })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (user && user.active) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = sha256(rawToken);

    // Invalidate any previous unused reset tokens for this user.
    await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokens.userId, user.id),
          isNull(passwordResetTokens.usedAt),
        ),
      );

    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    const resetUrl = `${resolveAppBaseUrl()}/reset-password?token=${rawToken}`;

    sent = await sendEmail({
      to: user.email,
      subject: "Reset your password — إعادة تعيين كلمة المرور",
      text: [
        `Hello ${user.name},`,
        "",
        "We received a request to reset your password for Opht Maintenance Sys.",
        "Open the link below within 60 minutes to choose a new password:",
        resetUrl,
        "",
        "If you did not request this, you can safely ignore this email.",
        "",
        "----------------------------------------",
        "",
        `مرحباً ${user.name}،`,
        "",
        "تلقّينا طلباً لإعادة تعيين كلمة المرور لحسابك في نظام صيانة أجهزة العيون.",
        "افتح الرابط التالي خلال 60 دقيقة لاختيار كلمة مرور جديدة:",
        resetUrl,
        "",
        "إذا لم تطلب ذلك يمكنك تجاهل هذه الرسالة بأمان.",
      ].join("\n"),
    });

    await recordAudit({
      actor: { id: user.id, email: user.email },
      action: "update",
      entity: "password_reset_tokens",
      entityId: user.id,
      newValues: { requested: true, emailSent: sent },
      ipAddress: ip === "unknown" ? null : ip,
    });
  }

  // Always return a uniform success state to prevent email enumeration.
  return {
    success: true,
    emailSent: sent,
    emailConfigured: configured,
  };
}
