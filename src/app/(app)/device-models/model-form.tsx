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
import { DEVICE_CATEGORY_LABELS } from "@/lib/labels";
import type { DeviceModel } from "@/db/schema";

const initialState: ActionState = {};

export function DeviceModelForm({ model }: { model?: DeviceModel }) {
  const [state, formAction, pending] = useActionState(
    model ? updateDeviceModel : createDeviceModel,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {model && <input type="hidden" name="id" value={model.id} />}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="manufacturer" className={labelClass}>
            Manufacturer *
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
            Model *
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
      <div>
        <label htmlFor="category" className={labelClass}>
          Category *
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
              {label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="notes" className={labelClass}>
          Notes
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

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Saving…" : model ? "Save changes" : "Create model"}
        </button>
        <Link href="/device-models" className={buttonSecondaryClass}>
          Back to list
        </Link>
      </div>
    </form>
  );
}
