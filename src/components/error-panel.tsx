"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useLocale } from "@/lib/i18n/client";

export function ErrorPanel({
  error,
  reset,
  homeHref,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref: string;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  useEffect(() => {
    console.error("[ui] route error", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg rounded-xl border border-rose-500/30 bg-white p-6 text-center dark:bg-[#0D1A2D]">
      <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
        {isAr ? "تعذّر تحميل هذه الصفحة" : "This page could not be loaded"}
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {isAr
          ? "حدث خطأ غير متوقع. يمكنك إعادة المحاولة أو العودة إلى الصفحة الرئيسية."
          : "An unexpected error occurred. You can retry, or go back to the start page."}
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-xs text-slate-400">
          {isAr ? "المرجع:" : "Reference:"} {error.digest}
        </p>
      )}
      <div className="mt-6 flex justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-[#0B2545] px-4 py-2 text-sm font-medium text-white hover:bg-[#133560]"
        >
          {isAr ? "إعادة المحاولة" : "Try again"}
        </button>
        <Link
          href={homeHref}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {isAr ? "الصفحة الرئيسية" : "Go home"}
        </Link>
      </div>
    </div>
  );
}

export function NotFoundPanel({ homeHref }: { homeHref: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-[#0D1A2D]">
      <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
        {isAr ? "غير موجود" : "Not found"}
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {isAr
          ? "السجل الذي تبحث عنه غير موجود أو ليست لديك صلاحية الوصول إليه."
          : "The record you are looking for does not exist or you do not have access to it."}
      </p>
      <Link
        href={homeHref}
        className="mt-6 inline-block rounded-lg bg-[#0B2545] px-4 py-2 text-sm font-medium text-white hover:bg-[#133560]"
      >
        {isAr ? "الصفحة الرئيسية" : "Go home"}
      </Link>
    </div>
  );
}

export function LoadingPanel() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-6 w-48 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-4 w-80 rounded bg-slate-100 dark:bg-slate-800/70" />
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1A2D]">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-4 rounded bg-slate-100 dark:bg-slate-800/70" />
        ))}
      </div>
    </div>
  );
}
