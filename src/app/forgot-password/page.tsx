import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { getI18n } from "@/lib/i18n/server";
import { getSettings } from "@/lib/settings";
import { buildWhatsAppWebUrl } from "@/lib/whatsapp";
import { ForgotPasswordForm } from "./forgot-form";

export default async function ForgotPasswordPage() {
  const [{ locale }, settings] = await Promise.all([getI18n(), getSettings()]);
  const isAr = locale === "ar";

  const supportWhatsAppUrl = settings.companyPhone
    ? buildWhatsAppWebUrl(
        settings.companyPhone,
        isAr
          ? "مرحباً، أحتاج مساعدة لإعادة تعيين كلمة المرور الخاصة بحسابي في نظام صيانة أجهزة العيون."
          : "Hello, I need help resetting my password for Opht Maintenance Sys.",
      )
    : null;

  return (
    <AuthShell
      title={isAr ? "نسيت كلمة المرور" : "Forgot password"}
      subtitle={
        isAr
          ? "أدخل بريدك الإلكتروني وسنرسل لك رابطاً آمناً لإعادة تعيين كلمة المرور."
          : "Enter your account email and we will send you a secure link to reset your password."
      }
      footer={
        <>
          {isAr ? "تذكرت كلمة المرور؟" : "Remembered your password?"}{" "}
          <Link
            href="/login"
            className="font-medium text-[#0F766E] underline underline-offset-4 hover:text-[#0B2545]"
          >
            {isAr ? "تسجيل الدخول" : "Sign in"}
          </Link>
        </>
      }
    >
      <ForgotPasswordForm
        supportWhatsAppUrl={supportWhatsAppUrl}
        supportEmail={settings.companyEmail ?? null}
      />
    </AuthShell>
  );
}
