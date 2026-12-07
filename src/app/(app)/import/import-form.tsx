"use client";

import { useActionState, useState } from "react";
import { importCsv } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { IMPORT_LABELS, IMPORT_TEMPLATES, type ImportEntity } from "@/lib/import-templates";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function ImportForm() {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(importCsv, initialState);
  const [entity, setEntity] = useState<ImportEntity>("clients");

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      <div>
        <label htmlFor="entity" className={labelClass}>
          {isAr ? "نوع الاستيراد *" : "Import type *"}
        </label>
        <select
          id="entity"
          name="entity"
          value={entity}
          onChange={(e) => setEntity(e.target.value as ImportEntity)}
          className={inputClass}
        >
          {Object.entries(IMPORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {tr(label)}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-[#0B1526] dark:text-slate-300">
        <p className="font-medium text-slate-700 dark:text-slate-200">
          {isAr ? "ترويسة ملف CSV المطلوبة" : "Required CSV header"}
        </p>
        <code
          dir="ltr"
          className="mt-1 block break-all text-left text-xs text-slate-800 dark:text-teal-300"
        >
          {IMPORT_TEMPLATES[entity]}
        </code>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {isAr
            ? "عند استيراد الأجهزة، يتم إنشاء العملاء والمواقع والطرازات غير الموجودة تلقائياً من قيم الصفوف. صيغة التاريخ YYYY-MM-DD."
            : "For devices, missing clients, sites and device models are created automatically from the row values. Dates use YYYY-MM-DD."}
        </p>
      </div>

      <div>
        <label htmlFor="file" className={labelClass}>
          {isAr ? "ملف CSV *" : "CSV file *"}
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className={inputClass}
        />
      </div>

      {state.error && (
        <p className="break-words text-sm text-rose-600">{state.error}</p>
      )}
      {state.success && (
        <p className="text-sm text-emerald-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الاستيراد..."
            : "Importing…"
          : isAr
            ? "استيراد البيانات"
            : "Import"}
      </button>
    </form>
  );
}
