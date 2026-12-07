import crypto from "node:crypto";
import Link from "next/link";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { passwordResetTokens, users } from "@/db/schema";
import { AuthShell } from "@/components/auth-shell";
import { AlertBanner } from "@/components/ui/card";
import { buttonClass } from "@/lib/form-state";
import { getI18n } from "@/lib/i18n/server";
import { ResetPasswordForm } from "./reset-form";

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ token }, { locale }] = await Promise.all([searchParams, getI18n()]);
  const isAr = locale === "ar";
  const rawToken = token?.trim() ?? "";

  let validRecord: { role: string } | null = null;
  if (rawToken.length >= 32) {
    const [row] = await db
      .select({ role: users.role, active: users.active })
      .from(passwordResetTokens)
      .innerJoin(users, eq(passwordResetTokens.userId, users.id))
      .where(
        and(
          eq(passwordResetTokens.tokenHash, sha256(rawToken)),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (row && row.active) {
      validRecord = { role: row.role };
    }
  }

  return (
    <AuthShell
      title={isAr ? "إعادة تعيين كلمة المرور" : "Reset password"}
      subtitle={
        isAr
          ? "اختر كلمة مرور جديدة قوية لحسابك."
          : "Choose a strong new password for your account."
      }
      footer={
        <>
          <Link
            href="/login"
            className="font-medium text-[#0F766E] underline underline-offset-4 hover:text-[#0B2545]"
          >
            {isAr ? "العودة إلى تسجيل الدخول" : "Back to sign in"}
          </Link>
        </>
      }
    >
      {validRecord ? (
        <ResetPasswordForm
          token={rawToken}
          minLength={validRecord.role === "client" ? 8 : 12}
        />
      ) : (
        <div className="space-y-5">
          <AlertBanner tone="error">
            {isAr
              ? "رابط إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية. يرجى طلب رابط جديد."
              : "This password reset link is invalid or has expired. Please request a new link."}
          </AlertBanner>
          <Link
            href="/forgot-password"
            className={`${buttonClass} min-h-[44px] w-full`}
          >
            {isAr ? "طلب رابط جديد" : "Request a new link"}
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
