"use client";

import { useActionState } from "react";
import { updateSettings } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import type { Settings } from "@/db/schema";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function SettingsForm({ settings }: { settings: Settings }) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    updateSettings,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      <div>
        <label htmlFor="companyName" className={labelClass}>
          {tr("Company name")}
        </label>
        <input
          id="companyName"
          name="companyName"
          maxLength={200}
          defaultValue={settings.companyName ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="companyAddress" className={labelClass}>
          {tr("Company address")}
        </label>
        <textarea
          id="companyAddress"
          name="companyAddress"
          rows={2}
          maxLength={2000}
          defaultValue={settings.companyAddress ?? ""}
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="companyEmail" className={labelClass}>
            {tr("Company email")}
          </label>
          <input
            id="companyEmail"
            name="companyEmail"
            type="email"
            maxLength={255}
            defaultValue={settings.companyEmail ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="companyPhone" className={labelClass}>
            {tr("Company phone")}
          </label>
          <input
            id="companyPhone"
            name="companyPhone"
            maxLength={40}
            defaultValue={settings.companyPhone ?? ""}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label htmlFor="taxRatePercent" className={labelClass}>
          {tr("VAT rate (%)")}
        </label>
        <input
          id="taxRatePercent"
          name="taxRatePercent"
          type="number"
          step="0.01"
          min={0}
          max={100}
          defaultValue={settings.taxRatePercent ?? "0"}
          className={inputClass}
          required
        />
        <p className="mt-1 text-xs text-slate-500">
          {isAr
            ? "تُطبق على الفواتير الجديدة عند إصدارها؛ الفواتير الصادرة تحتفظ بنسبة الضريبة الأصلية."
            : "Applied to new invoices when they are issued. Issued invoices keep the rate they were issued with."}
        </p>
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? tr("Saving…") : tr("Save settings")}
      </button>
    </form>
  );
}
