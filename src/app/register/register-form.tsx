"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { registerPortalUser } from "./actions";
import { AuthShell } from "@/components/auth-shell";
import { AlertBanner } from "@/components/ui/card";
import {
  buttonClass,
  inputClass,
  labelClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

export function RegisterForm({
  invite,
  inviteClientName,
  inviteEmail,
  inviteError,
}: {
  invite: string;
  inviteClientName?: string | null;
  inviteEmail?: string | null;
  inviteError?: string | null;
}) {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const [showPassword, setShowPassword] = useState(false);
  const [state, action, pending] = useActionState(
    async (_prev: ActionState, formData: FormData) => {
      formData.set("invite", invite);
      return registerPortalUser(_prev, formData);
    },
    {} as ActionState,
  );

  return (
    <AuthShell
      title={t("auth.registerTitle")}
      subtitle={
        invite
          ? isAr
            ? "رابط الدعوة مرفق؛ أكمل بياناتك للوصول إلى أجهزة عيادتك وتذاكر الصيانة."
            : "Your invitation link is attached. Complete your details to access your clinic's devices and tickets."
          : t("auth.registerSubtitle")
      }
      footer={
        <>
          {t("auth.haveAccount")}{" "}
          <Link
            href="/login"
            className="font-medium text-[#0F766E] underline underline-offset-4 hover:text-[#0B2545]"
          >
            {t("auth.backToSignIn")}
          </Link>
        </>
      }
    >
      <form action={action} className="space-y-4">
        {inviteError && <AlertBanner tone="error">{inviteError}</AlertBanner>}
        {invite && !inviteError && (
          <AlertBanner tone="info">
            {isAr
              ? `تم التعرف على الدعوة${inviteClientName ? ` (${inviteClientName})` : ""} — سيتم ربط حسابك وتفعيله تلقائياً فور التسجيل.`
              : `Invitation detected${inviteClientName ? ` (${inviteClientName})` : ""} — your account will be linked and activated upon registration.`}
          </AlertBanner>
        )}

        <div>
          <label htmlFor="name" className={labelClass}>
            {t("auth.fullName")}
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            maxLength={120}
            autoComplete="name"
            placeholder={isAr ? "د. / م. الاسم الكامل" : "Dr. / Eng. Full Name"}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="email" className={labelClass}>
            {t("auth.email")}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            defaultValue={inviteEmail ?? ""}
            readOnly={Boolean(inviteEmail)}
            autoComplete="email"
            placeholder="name@hospital.org"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="password" className={labelClass}>
            {t("auth.password")}
          </label>
          <div className="relative mt-1.5">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              maxLength={100}
              autoComplete="new-password"
              placeholder={isAr ? "8 أحرف على الأقل" : "Minimum 8 characters"}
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
          <p className="mt-1.5 text-xs text-slate-500">
            {isAr ? "استخدم 8 أحرف على الأقل." : "Use at least 8 characters."}
          </p>
        </div>

        {state.error && <AlertBanner tone="error">{state.error}</AlertBanner>}
        {state.success && (
          <AlertBanner tone="success">
            {state.success}{" "}
            <Link href="/login" className="font-semibold underline">
              {t("auth.signIn")}
            </Link>
          </AlertBanner>
        )}

        <button
          type="submit"
          disabled={pending}
          className={`${buttonClass} min-h-[44px] w-full`}
        >
          <span>
            {pending ? t("auth.creatingAccount") : t("auth.createAccount")}
          </span>
          {!pending && <ArrowRight className="h-4 w-4 rtl:rotate-180" />}
        </button>
      </form>
    </AuthShell>
  );
}
