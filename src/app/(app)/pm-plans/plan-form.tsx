"use client";

import { useActionState } from "react";
import { createPmPlan, updatePmPlan } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";

const initialState: ActionState = {};

export type PlanFormModel = { id: string; label: string };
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
  const [state, formAction, pending] = useActionState(
    plan ? updatePmPlan : createPmPlan,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {plan && <input type="hidden" name="id" value={plan.id} />}

      <div>
        <label htmlFor="deviceModelId" className={labelClass}>
          Device model
        </label>
        {plan ? (
          <p className="text-sm text-gray-600">
            {models.find((m) => m.id === plan.deviceModelId)?.label ??
              plan.deviceModelId}{" "}
            <span className="text-xs text-gray-400">
              (fixed after creation)
            </span>
          </p>
        ) : (
          <select
            id="deviceModelId"
            name="deviceModelId"
            className={inputClass}
            required
          >
            <option value="">Choose a model…</option>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label htmlFor="templateId" className={labelClass}>
          PM template
        </label>
        <select
          id="templateId"
          name="templateId"
          defaultValue={plan?.templateId ?? ""}
          className={inputClass}
          required
        >
          <option value="">Choose a template…</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.label}
              {template.active ? "" : " (retired)"}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="intervalDays" className={labelClass}>
          Interval (days)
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
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            name="active"
            defaultChecked={plan.active}
          />
          Plan active
        </label>
      )}

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : plan ? "Save plan" : "Create plan"}
      </button>
      {!plan && (
        <p className="text-xs text-gray-500">
          Creating a plan schedules every in-service device of the model, first
          due one interval from today. When a PM is completed, the next
          occurrence is scheduled from the completion date.
        </p>
      )}
    </form>
  );
}
