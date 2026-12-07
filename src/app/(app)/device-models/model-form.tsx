"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createDeviceModel, updateDeviceModel } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import {
  DEVICE_CATEGORY_LABELS,
  DEVICE_RISK_CLASS_LABELS,
} from "@/lib/labels";
import { AlertBanner } from "@/components/ui/card";
import type { DeviceModel } from "@/db/schema";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function DeviceModelForm({ model }: { model?: DeviceModel }) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    model ? updateDeviceModel : createDeviceModel,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-5">
      {model && <input type="hidden" name="id" value={model.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="manufacturer" className={labelClass}>
            {tr("Manufacturer *")}
          </label>
          <input
            id="manufacturer"
            name="manufacturer"
            required
            maxLength={120}
            defaultValue={model?.manufacturer}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="model" className={labelClass}>
            {tr("Model *")}
          </label>
          <input
            id="model"
            name="model"
            required
            maxLength={120}
            defaultValue={model?.model}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="category" className={labelClass}>
            {tr("Category *")}
          </label>
          <select
            id="category"
            name="category"
            required
            defaultValue={model?.category ?? "other"}
            className={inputClass}
          >
            {Object.entries(DEVICE_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {tr(label)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="defaultRiskClass" className={labelClass}>
            {tr("Regulatory risk class")}
          </label>
          <select
            id="defaultRiskClass"
            name="defaultRiskClass"
            defaultValue={model?.defaultRiskClass ?? ""}
            className={inputClass}
          >
            <option value="">{tr("Not specified")}</option>
            {Object.entries(DEVICE_RISK_CLASS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {tr(label)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="gmdnCode" className={labelClass}>
            {isAr ? "رمز GMDN" : "GMDN code"}
          </label>
          <input
            id="gmdnCode"
            name="gmdnCode"
            maxLength={40}
            placeholder="e.g. 35412"
            defaultValue={model?.gmdnCode ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="electricalSafetyStandard" className={labelClass}>
            {isAr ? "معيار السلامة الكهربائية" : "Electrical safety standard"}
          </label>
          <input
            id="electricalSafetyStandard"
            name="electricalSafetyStandard"
            maxLength={80}
            placeholder="IEC 60601-1 / IEC 62353"
            defaultValue={model?.electricalSafetyStandard ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="recommendedPmIntervalDays" className={labelClass}>
            {isAr ? "دورية الصيانة الوقائية (أيام)" : "PM interval (days)"}
          </label>
          <input
            id="recommendedPmIntervalDays"
            name="recommendedPmIntervalDays"
            type="number"
            min={1}
            max={3650}
            placeholder="180"
            defaultValue={model?.recommendedPmIntervalDays ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="calibrationIntervalDays" className={labelClass}>
            {isAr ? "دورية المعايرة (أيام)" : "Calibration interval (days)"}
          </label>
          <input
            id="calibrationIntervalDays"
            name="calibrationIntervalDays"
            type="number"
            min={1}
            max={3650}
            placeholder="365"
            defaultValue={model?.calibrationIntervalDays ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="expectedLifespanYears" className={labelClass}>
            {isAr ? "العمر الافتراضي (سنوات)" : "Expected lifespan (yrs)"}
          </label>
          <input
            id="expectedLifespanYears"
            name="expectedLifespanYears"
            type="number"
            min={1}
            max={50}
            placeholder="10"
            defaultValue={model?.expectedLifespanYears ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="operatorManualUrl" className={labelClass}>
            {isAr
              ? "رابط دليل التشغيل (OEM Operator Manual)"
              : "OEM Operator manual URL"}
          </label>
          <input
            id="operatorManualUrl"
            name="operatorManualUrl"
            type="url"
            maxLength={1000}
            placeholder="https://..."
            defaultValue={model?.operatorManualUrl ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="serviceManualUrl" className={labelClass}>
            {isAr
              ? "رابط دليل الصيانة (OEM Service Manual)"
              : "OEM Service manual URL"}
          </label>
          <input
            id="serviceManualUrl"
            name="serviceManualUrl"
            type="url"
            maxLength={1000}
            placeholder="https://..."
            defaultValue={model?.serviceManualUrl ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label htmlFor="notes" className={labelClass}>
          {tr("Notes")}
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          maxLength={4000}
          defaultValue={model?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <AlertBanner tone="error">{state.error}</AlertBanner>}
      {state.success && (
        <AlertBanner tone="success">{state.success}</AlertBanner>
      )}

      <div className="flex flex-wrap gap-2.5 pt-1">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending
            ? tr("Saving…")
            : model
              ? tr("Save changes")
              : tr("Create model")}
        </button>
        <Link href="/device-models" className={buttonSecondaryClass}>
          {tr("Back to list")}
        </Link>
      </div>
    </form>
  );
}
