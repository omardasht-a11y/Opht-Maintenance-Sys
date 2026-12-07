"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { AlertBanner } from "@/components/ui/card";
import { buttonClass, labelClass } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";
import { resetPasswordWithToken, type ResetPasswordState } from "./actions";

const initialState: ResetPasswordState = {};

export function ResetPasswordForm({
  token,
  minLength,
}: {
  token: string;
  minLength: number;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [state, formAction, pending] = useActionState(
    resetPasswordWithToken,
    initialState,
  );

  if (state.success) {
    return (
      <div className="space-y-5">
        <AlertBanner tone="success">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {isAr
                ? "تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة."
                : "Your password has been updated successfully. You can now sign in with your new password."}
            </span>
          </div>
        </AlertBanner>
        <Link href="/login" className={`${buttonClass} min-h-[44px] w-full`}>
          <span>{isAr ? "الذهاب إلى تسجيل الدخول" : "Go to sign in"}</span>
          <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="token" value={token} />

      <div>
        <label htmlFor="password" className={labelClass}>
          {isAr ? "كلمة المرور الجديدة" : "New password"}
        </label>
        <div className="relative mt-1.5">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={minLength}
            maxLength={100}
            autoComplete="new-password"
            placeholder={
              isAr
                ? `على الأقل ${minLength} حرفاً`
                : `At least ${minLength} characters`
            }
            className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pe-11 ps-3.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 transition focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-700"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="confirmPassword" className={labelClass}>
          {isAr ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}
        </label>
        <div className="relative mt-1.5">
          <input
            id="confirmPassword"
            name="confirmPassword"
            type={showConfirm ? "text" : "password"}
            required
            minLength={minLength}
            maxLength={100}
            autoComplete="new-password"
            placeholder={
              isAr ? "أعد إدخال كلمة المرور" : "Re-enter your new password"
            }
            className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pe-11 ps-3.5 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 transition focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
          />
          <button
            type="button"
            onClick={() => setShowConfirm((v) => !v)}
            aria-label={showConfirm ? "Hide password" : "Show password"}
            className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-700"
          >
            {showConfirm ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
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
              ? "جاري الحفظ..."
              : "Updating..."
            : isAr
              ? "حفظ كلمة المرور الجديدة"
              : "Save new password"}
        </span>
        {!pending && <ArrowRight className="h-4 w-4 rtl:rotate-180" />}
      </button>
    </form>
  );
}
