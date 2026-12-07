"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { useLocale } from "@/lib/i18n/client";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n/messages";

/**
 * Switches between English (LTR) and Arabic (RTL), persisting the choice in
 * a cookie so both Server Components and Client Components render in the
 * selected language and layout direction.
 */
export function DirectionToggle() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const [isPending, startTransition] = useTransition();

  function toggle() {
    const nextLocale: Locale = locale === "ar" ? "en" : "ar";
    const nextDir = nextLocale === "ar" ? "rtl" : "ltr";

    document.cookie = `${LOCALE_COOKIE}=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = nextLocale;
    document.documentElement.dir = nextDir;
    try {
      window.localStorage.setItem("opht-dir", nextDir);
    } catch {
      // Ignore storage errors.
    }

    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={isPending}
      title={
        locale === "ar"
          ? t("shell.switchToEnglish")
          : t("shell.switchToArabic")
      }
      aria-label={
        locale === "ar"
          ? t("shell.switchToEnglish")
          : t("shell.switchToArabic")
      }
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60"
    >
      <Languages className="h-3.5 w-3.5 text-[#0F766E]" />
      <span>{locale === "ar" ? "EN" : "عربي"}</span>
    </button>
  );
}
