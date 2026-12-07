"use client";

import { Cpu } from "lucide-react";
import {
  DEVICE_CATEGORY_LABELS,
  DEVICE_RISK_CLASS_LABELS,
  type DeviceCategory,
  type DeviceRiskClass,
} from "@/lib/labels";
import { useLocale } from "@/lib/i18n/client";

export type DeviceModelOption = {
  id: string;
  manufacturer: string;
  model: string;
  category: DeviceCategory;
  gmdnCode?: string | null;
  defaultRiskClass?: DeviceRiskClass | null;
  recommendedPmIntervalDays?: number | null;
  calibrationIntervalDays?: number | null;
  electricalSafetyStandard?: string | null;
  expectedLifespanYears?: number | null;
  notes: string | null;
};

/**
 * Displays all stored catalog metadata for the currently selected device model
 * across Staff and Client Portal forms.
 */
export function DeviceModelPreview({
  model,
}: {
  model: DeviceModelOption | undefined;
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";

  if (!model) return null;

  return (
    <div className="mt-2.5 rounded-xl border border-teal-200/80 bg-teal-50/60 p-4 text-xs dark:border-teal-800/70 dark:bg-[#0D2330]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
          <Cpu className="h-3.5 w-3.5" />
          {isAr ? "بيانات موديل الجهاز المختار" : "Selected model details"}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center rounded-full bg-teal-100/90 px-2 py-0.5 text-[11px] font-medium text-teal-800 dark:bg-teal-900/60 dark:text-teal-200">
            {tr(DEVICE_CATEGORY_LABELS[model.category])}
          </span>
          {model.defaultRiskClass && (
            <span className="inline-flex items-center rounded-full bg-sky-100/90 px-2 py-0.5 text-[11px] font-medium text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">
              {tr(DEVICE_RISK_CLASS_LABELS[model.defaultRiskClass])}
            </span>
          )}
        </div>
      </div>

      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-3">
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            {tr("Manufacturer")}
          </dt>
          <dd className="font-medium text-slate-900 dark:text-slate-100">
            {model.manufacturer}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            {tr("Model")}
          </dt>
          <dd className="font-medium text-slate-900 dark:text-slate-100">
            {model.model}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? "رمز GMDN" : "GMDN code"}
          </dt>
          <dd className="font-mono text-slate-800 dark:text-slate-200">
            {model.gmdnCode ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? "دورية الصيانة الوقائية" : "PM interval"}
          </dt>
          <dd className="font-mono text-slate-800 dark:text-slate-200">
            {model.recommendedPmIntervalDays
              ? isAr
                ? `كل ${model.recommendedPmIntervalDays} يوم`
                : `Every ${model.recommendedPmIntervalDays}d`
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? "دورية المعايرة" : "Calibration interval"}
          </dt>
          <dd className="font-mono text-slate-800 dark:text-slate-200">
            {model.calibrationIntervalDays
              ? isAr
                ? `كل ${model.calibrationIntervalDays} يوم`
                : `Every ${model.calibrationIntervalDays}d`
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? "السلامة الكهربائية / العمر" : "Safety std / Lifespan"}
          </dt>
          <dd className="text-slate-800 dark:text-slate-200">
            {[
              model.electricalSafetyStandard,
              model.expectedLifespanYears
                ? isAr
                  ? `${model.expectedLifespanYears} سنوات`
                  : `${model.expectedLifespanYears} yrs`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "—"}
          </dd>
        </div>
        <div className="sm:col-span-3">
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            {tr("Notes")}
          </dt>
          <dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
            {model.notes?.trim()
              ? model.notes
              : isAr
                ? "لا توجد مواصفات أو ملاحظات مسجلة لهذا الموديل."
                : "No technical specifications or notes recorded for this model."}
          </dd>
        </div>
      </dl>
    </div>
  );
}
