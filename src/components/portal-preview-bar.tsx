"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { useLocale } from "@/lib/i18n/client";

const COOKIE_NAME = "opht-portal-client-id";

export function PortalPreviewBar({
  clients,
  activeClientId,
}: {
  clients: { id: string; name: string }[];
  activeClientId: string;
}) {
  const router = useRouter();
  const { locale } = useLocale();
  const isAr = locale === "ar";

  function handleChange(clientId: string) {
    document.cookie = `${COOKIE_NAME}=${clientId}; path=/; max-age=86400; SameSite=Lax`;
    router.refresh();
  }

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/90 px-4 py-2.5 text-xs text-[#0B2545] dark:border-teal-800/70 dark:bg-[#0D2330] dark:text-slate-100">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
          <Eye className="h-3.5 w-3.5" />
          {isAr ? "وضع معاينة بوابة العملاء (إدارة)" : "Staff Portal Preview"}
        </span>
        <span className="text-slate-400 dark:text-slate-500">·</span>
        <label
          htmlFor="portal-client-switch"
          className="text-slate-700 dark:text-slate-300"
        >
          {isAr ? "العميل المعروض:" : "Viewing as:"}
        </label>
        <select
          id="portal-client-switch"
          value={activeClientId}
          onChange={(e) => handleChange(e.target.value)}
          className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-[#0F766E] focus:outline-none dark:border-slate-600 dark:bg-[#09111E] dark:text-slate-100"
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <Link
        href="/"
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#13315C] dark:bg-[#0F766E] dark:hover:bg-[#115E59]"
      >
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
        {isAr ? "العودة لتطبيق الفريق" : "Back to Staff App"}
      </Link>
    </div>
  );
}
