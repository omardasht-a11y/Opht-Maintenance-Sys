"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, ArrowRight, Mail, MessageCircle } from "lucide-react";
import { AlertBanner } from "@/components/ui/card";
import { buttonClass, inputClass, labelClass } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";
import {
  requestPasswordReset,
  type ForgotPasswordState,
} from "./actions";

const initialState: ForgotPasswordState = {};

export function ForgotPasswordForm({
  supportWhatsAppUrl,
  supportEmail,
}: {
  supportWhatsAppUrl: string | null;
  supportEmail: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    requestPasswordReset,
    initialState,
  );

  if (state.success) {
    return (
      <div className="space-y-5">
        <AlertBanner tone="success">
          {isAr
            ? "إذا كان البريد الإلكتروني مسجلاً ونشطاً، فقد تم إنشاء رابط إعادة تعيين كلمة المرور (صالح لمدة 60 دقيقة)."
            : "If an active account matches that email, a password reset link has been generated (valid for 60 minutes)."}
        </AlertBanner>

        {state.emailConfigured === false && (
          <AlertBanner tone="info">
            {isAr
              ? "ملاحظة: خدمة إرسال البريد الإلكتروني التلقائي غير مفعّلة حالياً على السيرفر. يمكنك التواصل مع مدير النظام لإعادة تعيين كلمة المرور مباشرة من صفحة المستخدمين."
              : "Note: Automated email delivery is not configured on this server yet. Please contact your system administrator to reset your password directly from the Users page."}
          </AlertBanner>
        )}

        {(supportWhatsAppUrl || supportEmail) && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs text-slate-600 space-y-2.5">
            <p className="font-medium text-slate-800">
              {isAr ? "تحتاج مساعدة فورية؟" : "Need immediate assistance?"}
            </p>
            <div className="flex flex-wrap gap-2">
              {supportWhatsAppUrl && (
                <a
                  href={supportWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-[#1ebe5d]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {isAr ? "تواصل مع الإدارة عبر واتساب" : "Contact admin on WhatsApp"}
                </a>
              )}
              {supportEmail && (
                <a
                  href={`mailto:${supportEmail}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {supportEmail}
                </a>
              )}
            </div>
          </div>
        )}

        <Link
          href="/login"
          className={`${buttonClass} min-h-[44px] w-full`}
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          <span>{isAr ? "العودة إلى تسجيل الدخول" : "Back to sign in"}</span>
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label htmlFor="email" className={labelClass}>
          {isAr ? "البريد الإلكتروني" : "Email address"}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="engineer@clinic.org"
          className={inputClass}
        />
      </div>

      {state.error && <AlertBanner tone="error">{state.error}</AlertBanner>}

      <button
        type="submit"
        disabled={pending}
        className={`${buttonClass} min-h-[44px] w-full`}
      >
        <span>
          {pending
            ? isAr
              ? "جاري الإرسال..."
              : "Sending..."
            : isAr
              ? "إرسال رابط إعادة التعيين"
              : "Send reset link"}
        </span>
        {!pending && <ArrowRight className="h-4 w-4 rtl:rotate-180" />}
      </button>
    </form>
  );
}
