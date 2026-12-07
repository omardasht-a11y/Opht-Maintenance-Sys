"use client";

import { useActionState } from "react";
import { createLaborRate, updateLaborRate } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function LaborRateForm({
  rate,
}: {
  rate?: {
    id: string;
    name: string;
    hourlyRateUsd: string;
    isDefault: boolean;
    active: boolean;
    notes: string | null;
  };
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    rate ? updateLaborRate : createLaborRate,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {rate && <input type="hidden" name="id" value={rate.id} />}
      <div>
        <label htmlFor="name" className={labelClass}>
          {isAr ? "اسم الفئة" : "Name"}
        </label>
        <input
          id="name"
          name="name"
          maxLength={200}
          defaultValue={rate?.name ?? ""}
          className={inputClass}
          placeholder={
            isAr
              ? "مثال: مهندس أجهزة طبية أول"
              : "e.g. Senior biomedical engineer"
          }
          required
        />
      </div>
      <div>
        <label htmlFor="hourlyRate" className={labelClass}>
          {isAr ? "أجر الساعة (دولار)" : "Hourly rate (USD)"}
        </label>
        <input
          id="hourlyRate"
          name="hourlyRate"
          type="number"
          step="0.01"
          min={0}
          defaultValue={rate?.hourlyRateUsd ?? ""}
          className={inputClass}
          required
        />
      </div>
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            name="isDefault"
            defaultChecked={rate?.isDefault ?? false}
            className="h-4 w-4 rounded border-slate-300"
          />
          {isAr ? "السعر الافتراضي" : "Default rate"}
          <span className="text-xs text-slate-500">
            {isAr
              ? "يُستخدم عندما لا يحتوي أمر العمل على سعر عقد؛ تعيينه كافتراضي يلغي التعيين عن السعر السابق"
              : "used when a work order has no contract rate; making this the default clears the flag on the current one"}
          </span>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            name="active"
            defaultChecked={rate?.active ?? true}
            className="h-4 w-4 rounded border-slate-300"
          />
          {isAr ? "نشط" : "Active"}
        </label>
      </div>
      <div>
        <label htmlFor="notes" className={labelClass}>
          {isAr ? "ملاحظات (اختياري)" : "Notes (optional)"}
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={2000}
          defaultValue={rate?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-emerald-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الحفظ..."
            : "Saving…"
          : rate
            ? isAr
              ? "حفظ السعر"
              : "Save rate"
            : isAr
              ? "إضافة السعر"
              : "Add rate"}
      </button>
    </form>
  );
}
