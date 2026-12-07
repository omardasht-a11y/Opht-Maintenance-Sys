"use client";

import { useActionState, useState } from "react";
import { createCalibration, updateCalibration } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

type Value = {
  parameter: string;
  asFound?: string;
  asLeft?: string;
  measured: string;
  expected: string;
  tolerance: string;
};

const initialState: ActionState = {};

const emptyValue: Value = {
  parameter: "",
  asFound: "",
  asLeft: "",
  measured: "",
  expected: "",
  tolerance: "",
};

export function CalibrationForm({
  calibration,
  devices,
  standards,
  lockedWorkOrderNumber,
  workOrderId,
  defaultDeviceId,
}: {
  calibration?: {
    id: string;
    deviceId: string;
    referenceStandardId: string;
    result: "pass" | "fail";
    performedAt: string;
    nextDueDate: string | null;
    ambientTempC?: string | null;
    relativeHumidityPct?: string | null;
    notes: string | null;
    measuredValues: Value[];
  };
  devices: { id: string; label: string }[];
  standards: {
    id: string;
    label: string;
    expired: boolean;
  }[];
  lockedWorkOrderNumber?: string | null;
  workOrderId?: string | null;
  defaultDeviceId?: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    calibration ? updateCalibration : createCalibration,
    initialState,
  );
  const [values, setValues] = useState<Value[]>(
    calibration?.measuredValues && calibration.measuredValues.length > 0
      ? calibration.measuredValues
      : [{ ...emptyValue }],
  );

  function updateValue(index: number, patch: Partial<Value>) {
    setValues((prev) =>
      prev.map((v, i) => (i === index ? { ...v, ...patch } : v)),
    );
  }

  return (
    <form action={formAction} className="max-w-2xl space-y-4">
      {calibration && <input type="hidden" name="id" value={calibration.id} />}
      {workOrderId && (
        <input type="hidden" name="workOrderId" value={workOrderId} />
      )}
      <input
        type="hidden"
        name="measuredValues"
        value={JSON.stringify(values)}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="deviceId" className={labelClass}>
            {isAr ? "الجهاز" : "Device"}
          </label>
          <select
            id="deviceId"
            name="deviceId"
            defaultValue={calibration?.deviceId ?? defaultDeviceId ?? ""}
            className={inputClass}
            required
          >
            <option value="">{isAr ? "اختر جهازاً..." : "Choose a device…"}</option>
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="referenceStandardId" className={labelClass}>
            {isAr ? "المعيار المرجعي" : "Reference standard"}
          </label>
          <select
            id="referenceStandardId"
            name="referenceStandardId"
            defaultValue={calibration?.referenceStandardId ?? ""}
            className={inputClass}
            required
          >
            <option value="">{isAr ? "اختر معياراً مرجعياً..." : "Choose a standard…"}</option>
            {standards.map((standard) => (
              <option key={standard.id} value={standard.id}>
                {standard.label}
                {standard.expired ? (isAr ? " — منتهي الصلاحية" : " — EXPIRED") : ""}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            {isAr
              ? "لا يمكن تسجيل المعايرة كناجحة إذا كانت شهادة المعيار المرجعي منتهية الصلاحية."
              : "A calibration against a standard with an expired certificate cannot be recorded as passed."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="result" className={labelClass}>
            {isAr ? "النتيجة" : "Result"}
          </label>
          <select
            id="result"
            name="result"
            defaultValue={calibration?.result ?? "pass"}
            className={inputClass}
          >
            <option value="pass">{isAr ? "ناجح" : "Pass"}</option>
            <option value="fail">{isAr ? "فاشل" : "Fail"}</option>
          </select>
        </div>
        <div>
          <label htmlFor="performedAt" className={labelClass}>
            {isAr ? "تاريخ التنفيذ" : "Performed on"}
          </label>
          <input
            id="performedAt"
            name="performedAt"
            type="date"
            defaultValue={calibration?.performedAt ?? ""}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label htmlFor="nextDueDate" className={labelClass}>
            {isAr ? "الاستحقاق القادم (اختياري)" : "Next due (optional)"}
          </label>
          <input
            id="nextDueDate"
            name="nextDueDate"
            type="date"
            defaultValue={calibration?.nextDueDate ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ambientTempC" className={labelClass}>
            {isAr ? "درجة الحرارة المحيطة (°C)" : "Ambient temperature (°C)"}
          </label>
          <input
            id="ambientTempC"
            name="ambientTempC"
            type="number"
            step="0.1"
            defaultValue={calibration?.ambientTempC ?? ""}
            placeholder="22.0"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="relativeHumidityPct" className={labelClass}>
            {isAr ? "الرطوبة النسبية (%RH)" : "Relative humidity (%RH)"}
          </label>
          <input
            id="relativeHumidityPct"
            name="relativeHumidityPct"
            type="number"
            step="0.1"
            min={0}
            max={100}
            defaultValue={calibration?.relativeHumidityPct ?? ""}
            placeholder="45.0"
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <span className={labelClass}>
          {isAr
            ? "القيم المقاسة (قبل الضبط / بعد الضبط)"
            : "Measured values (As-Found / As-Left)"}
        </span>
        <div className="mt-1 space-y-2">
          <div className="grid grid-cols-6 gap-2 text-xs text-slate-400">
            <span>{isAr ? "المعامل" : "Parameter"}</span>
            <span>{isAr ? "قبل الضبط" : "As-Found"}</span>
            <span>{isAr ? "بعد الضبط" : "As-Left"}</span>
            <span>{isAr ? "القيمة المقاسة" : "Measured"}</span>
            <span>{isAr ? "المتوقعة" : "Expected"}</span>
            <span>{isAr ? "السماحية" : "Tolerance"}</span>
          </div>
          {values.map((value, index) => (
            <div key={index} className="grid grid-cols-6 gap-2">
              <input
                value={value.parameter}
                onChange={(e) => updateValue(index, { parameter: e.target.value })}
                maxLength={200}
                placeholder={isAr ? "مثال: ضغط العين" : "IOP accuracy"}
                className={inputClass}
              />
              <input
                value={value.asFound ?? ""}
                onChange={(e) => updateValue(index, { asFound: e.target.value })}
                maxLength={100}
                placeholder="16.1"
                className={inputClass}
              />
              <input
                value={value.asLeft ?? ""}
                onChange={(e) =>
                  updateValue(index, {
                    asLeft: e.target.value,
                    measured: value.measured || e.target.value,
                  })
                }
                maxLength={100}
                placeholder="15.1"
                className={inputClass}
              />
              <input
                value={value.measured}
                onChange={(e) => updateValue(index, { measured: e.target.value })}
                maxLength={100}
                placeholder="15.2 mmHg"
                className={inputClass}
              />
              <input
                value={value.expected}
                onChange={(e) => updateValue(index, { expected: e.target.value })}
                maxLength={100}
                placeholder="15.0 mmHg"
                className={inputClass}
              />
              <div className="flex gap-1">
                <input
                  value={value.tolerance}
                  onChange={(e) =>
                    updateValue(index, { tolerance: e.target.value })
                  }
                  maxLength={100}
                  placeholder="±1.5"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() =>
                    setValues((prev) => prev.filter((_, i) => i !== index))
                  }
                  disabled={values.length === 1}
                  className="px-1 text-xs text-rose-500 hover:text-rose-700 disabled:opacity-30"
                  aria-label={isAr ? "حذف القيمة" : "Remove value"}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setValues((prev) => [...prev, { ...emptyValue }])}
          className={buttonSecondaryClass + " mt-2"}
        >
          {isAr ? "إضافة قيمة" : "Add value"}
        </button>
      </div>

      <div>
        <label htmlFor="notes" className={labelClass}>
          {isAr ? "ملاحظات (اختياري)" : "Notes (optional)"}
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={4000}
          defaultValue={calibration?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {lockedWorkOrderNumber && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {isAr ? "أمر العمل المرتبط:" : "Linked work order:"}{" "}
          <span className="font-medium">{lockedWorkOrderNumber}</span>
        </p>
      )}

      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-emerald-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الحفظ..."
            : "Saving…"
          : calibration
            ? isAr
              ? "حفظ المعايرة"
              : "Save calibration"
            : isAr
              ? "تسجيل المعايرة"
              : "Record calibration"}
      </button>
    </form>
  );
}
