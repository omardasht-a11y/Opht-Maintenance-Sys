"use client";

import { useActionState } from "react";
import { createStockLocation, updateStockLocation } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function StockLocationForm({
  location,
}: {
  location?: {
    id: string;
    name: string;
    type: "warehouse" | "van";
    active: boolean;
  };
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    location ? updateStockLocation : createStockLocation,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {location && <input type="hidden" name="id" value={location.id} />}
      <div>
        <label htmlFor="name" className={labelClass}>
          {isAr ? "اسم الموقع" : "Name"}
        </label>
        <input
          id="name"
          name="name"
          maxLength={200}
          defaultValue={location?.name ?? ""}
          className={inputClass}
          required
          placeholder={
            location
              ? undefined
              : isAr
                ? "مثال: المستودع الرئيسي، سيارة الصيانة 1"
                : "e.g. Main warehouse, Van 1"
          }
        />
      </div>
      <div>
        <label htmlFor="type" className={labelClass}>
          {isAr ? "النوع" : "Type"}
        </label>
        <select
          id="type"
          name="type"
          defaultValue={location?.type ?? "warehouse"}
          className={inputClass}
        >
          <option value="warehouse">{isAr ? "مستودع" : "Warehouse"}</option>
          <option value="van">{isAr ? "سيارة صيانة" : "Service van"}</option>
        </select>
      </div>
      <div className="flex items-center gap-2">
        <input
          id="active"
          name="active"
          type="checkbox"
          defaultChecked={location?.active ?? true}
          className="h-4 w-4 rounded border-slate-300"
        />
        <label htmlFor="active" className="text-sm text-slate-700 dark:text-slate-300">
          {isAr
            ? "نشط (المواقع غير النشطة لا تظهر في الحركات الجديدة)"
            : "Active (inactive locations are hidden from new movements)"}
        </label>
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
          : location
            ? isAr
              ? "حفظ الموقع"
              : "Save location"
            : isAr
              ? "إضافة الموقع"
              : "Add location"}
      </button>
    </form>
  );
}
