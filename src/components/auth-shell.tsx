"use client";

import { ShieldCheck, ClipboardCheck, WifiOff } from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";
import { DirectionToggle } from "@/components/ui/direction-toggle";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useLocale } from "@/lib/i18n/client";

/**
 * Asymmetric split-screen authentication shell crafted for ophthalmic
 * biomedical engineering teams and clinic/hospital clients.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-canvas)] lg:grid lg:grid-cols-12">
      {/* Left Architectural Clinical Panel */}
      <aside className="relative hidden overflow-hidden bg-[#0B2545] p-10 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:p-14">
        {/* Subtle precision optical reticle schematic background */}
        <svg
          viewBox="0 0 560 560"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="pointer-events-none absolute -end-28 -top-24 h-[520px] w-[520px] opacity-30"
          aria-hidden="true"
        >
          <circle cx="280" cy="280" r="240" stroke="#94A3B8" strokeWidth="0.75" strokeDasharray="4 6" />
          <circle cx="280" cy="280" r="180" stroke="#2DD4BF" strokeWidth="1" className="animate-reticle" />
          <circle cx="280" cy="280" r="115" stroke="#94A3B8" strokeWidth="0.75" />
          <circle cx="280" cy="280" r="46" stroke="#2DD4BF" strokeWidth="1.25" />
          <circle cx="280" cy="280" r="5" fill="#2DD4BF" />
          <line x1="280" y1="20" x2="280" y2="540" stroke="#94A3B8" strokeWidth="0.6" />
          <line x1="20" y1="280" x2="540" y2="280" stroke="#94A3B8" strokeWidth="0.6" />
          <line x1="280" y1="90" x2="280" y2="110" stroke="#2DD4BF" strokeWidth="1.5" />
          <line x1="280" y1="450" x2="280" y2="470" stroke="#2DD4BF" strokeWidth="1.5" />
          <line x1="90" y1="280" x2="110" y2="280" stroke="#2DD4BF" strokeWidth="1.5" />
          <line x1="450" y1="280" x2="470" y2="280" stroke="#2DD4BF" strokeWidth="1.5" />
        </svg>

        {/* Brand header */}
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark variant="light" className="h-10 w-10" />
          <div>
            <div className="text-base font-semibold tracking-tight text-white">
              {t("brand.fullName")}
            </div>
            <div className="text-xs font-medium text-teal-300/90">
              {t("brand.staffSubtitle")}
            </div>
          </div>
        </div>

        {/* Center domain positioning */}
        <div className="relative z-10 my-10 max-w-md space-y-6">
          <h2 className="text-2xl font-semibold leading-snug tracking-tight text-white xl:text-3xl">
            {isAr
              ? "صيانة دقيقة لأنظمة الجراحة والتشخيص في طب العيون."
              : "Precision maintenance for ophthalmic surgical and diagnostic systems."}
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            {isAr
              ? "إدارة أجهزة الفاكو، المجاهر الجراحية، OCT، ليزر YAG، أجهزة القياس الحيوي وتونومتر ضغط العين من منصة هندسية واحدة."
              : "Manage phacoemulsification units, surgical microscopes, OCTs, YAG lasers, biometers, and tonometers from one traceable engineering workspace."}
          </p>

          <ul className="space-y-4 pt-2">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-300">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-medium text-white">
                  {isAr ? "تتبع المعايرة والشهادات" : "Calibration Traceability"}
                </div>
                <p className="text-xs text-slate-300/90">
                  {isAr
                    ? "توثيق المعايير المرجعية، القياسات المسموحة، وإصدار شهادات PDF."
                    : "Reference standard snapshots, measured tolerances, and certificate PDFs."}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-300">
                <ClipboardCheck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-medium text-white">
                  {isAr
                    ? "الصيانة الوقائية والتصحيحية"
                    : "Preventive & Corrective Control"}
                </div>
                <p className="text-xs text-slate-300/90">
                  {isAr
                    ? "قوائم فحص مرقّمة، سجل مخزون قطع الغيار، وفوترة العقود."
                    : "Versioned PM checklists, spare-parts stock ledger, and contract billing."}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-300">
                <WifiOff className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-medium text-white">
                  {isAr ? "جاهز للعمل دون إنترنت" : "Field-Ready Offline PWA"}
                </div>
                <p className="text-xs text-slate-300/90">
                  {isAr
                    ? "سجّل أوامر العمل وقطع الغيار داخل غرف العمليات مع مزامنة تلقائية."
                    : "Log work orders, parts, and checklists in operating rooms and sync automatically."}
                </p>
              </div>
            </li>
          </ul>
        </div>

        {/* Subtle footer note */}
        <div className="relative z-10 border-t border-white/10 pt-5 text-xs text-slate-400">
          {isAr
            ? "إدارة الخدمات الهندسية الطبية · عمليات موثقة بسجل تدقيق"
            : "Biomedical Service Management · Audit-Logged Operations"}
        </div>
      </aside>

      {/* Right Form Column */}
      <main className="flex min-h-[100dvh] flex-col lg:col-span-7">
        <div className="flex items-center justify-between px-6 py-4 sm:px-10">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandMark variant="dark" className="h-8 w-8" />
            <span className="text-sm font-semibold text-slate-900">
              {t("brand.fullName")}
            </span>
          </div>
          <div className="ms-auto flex items-center gap-2">
            <ThemeToggle />
            <DirectionToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-10 sm:px-10">
          <div className="w-full max-w-[420px]">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xs sm:p-9">
              <div className="mb-6">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  {title}
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>
              </div>
              {children}
            </div>
            {footer && (
              <div className="mt-6 text-center text-sm text-slate-600">
                {footer}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
