"use client";

import { useActionState, useState } from "react";
import { createPmPlan, updatePmPlan } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import {
  DeviceModelPreview,
  type DeviceModelOption,
} from "@/components/ui/device-model-preview";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export type PlanFormModel = DeviceModelOption & { label: string };
export type PlanFormTemplate = { id: string; label: string; active: boolean };

export function PmPlanForm({
  plan,
  models,
  templates,
}: {
  plan?: {
    id: string;
    deviceModelId: string;
    templateId: string;
    intervalDays: number;
    active: boolean;
  };
  models: PlanFormModel[];
  templates: PlanFormTemplate[];
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [selectedModelId, setSelectedModelId] = useState(
    plan?.deviceModelId ?? "",
  );
  const selectedModel = models.find((m) => m.id === selectedModelId);
  const [state, formAction, pending] = useActionState(
    plan ? updatePmPlan : createPmPlan,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {plan && <input type="hidden" name="id" value={plan.id} />}

      <div>
        <label htmlFor="deviceModelId" className={labelClass}>
          {isAr ? "طراز الجهاز" : "Device model"}
        </label>
        {plan ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {models.find((m) => m.id === plan.deviceModelId)?.label ??
              plan.deviceModelId}{" "}
            <span className="text-xs text-slate-400">
              {isAr ? "(ثابت بعد الإنشاء)" : "(fixed after creation)"}
            </span>
          </p>
        ) : (
          <select
            id="deviceModelId"
            name="deviceModelId"
            value={selectedModelId}
            onChange={(e) => setSelectedModelId(e.target.value)}
            className={inputClass}
            required
          >
            <option value="">{tr("Choose a model…")}</option>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
              </option>
            ))}
          </select>
        )}
        <DeviceModelPreview model={selectedModel} />
      </div>

      <div>
        <label htmlFor="templateId" className={labelClass}>
          {isAr ? "قالب الصيانة الوقائية" : "PM template"}
        </label>
        <select
          id="templateId"
          name="templateId"
          defaultValue={plan?.templateId ?? ""}
          className={inputClass}
          required
        >
          <option value="">{isAr ? "اختر قالباً..." : "Choose a template…"}</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.label}
              {template.active ? "" : isAr ? " (متقاعد)" : " (retired)"}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="intervalDays" className={labelClass}>
          {isAr ? "الفترة الدورية (بالأيام)" : "Interval (days)"}
        </label>
        <input
          id="intervalDays"
          name="intervalDays"
          type="number"
          min={1}
          max={3650}
          defaultValue={plan?.intervalDays ?? 90}
          className={inputClass}
          required
        />
      </div>

      {plan && (
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            name="active"
            defaultChecked={plan.active}
          />
          {isAr ? "الخطة نشطة" : "Plan active"}
        </label>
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
          : plan
            ? isAr
              ? "حفظ الخطة"
              : "Save plan"
            : isAr
              ? "إنشاء الخطة"
              : "Create plan"}
      </button>
      {!plan && (
        <p className="text-xs text-slate-500">
          {isAr
            ? "إنشاء الخطة يجدول تلقائياً جميع الأجهزة قيد الخدمة من هذا الطراز، بأول استحقاق بعد دورة واحدة من اليوم. وعند إكمال كل صيانة وقائية يتم جدولة الموعد التالي من تاريخ الإنجاز."
            : "Creating a plan schedules every in-service device of the model, first due one interval from today. When a PM is completed, the next occurrence is scheduled from the completion date."}
        </p>
      )}
    </form>
  );
}
