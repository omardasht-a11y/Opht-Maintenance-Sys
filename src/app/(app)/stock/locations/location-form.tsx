"use client";

import { useActionState } from "react";
import { createStockLocation, updateStockLocation } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";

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
  const [state, formAction, pending] = useActionState(
    location ? updateStockLocation : createStockLocation,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {location && <input type="hidden" name="id" value={location.id} />}
      <div>
        <label htmlFor="name" className={labelClass}>
          Name
        </label>
        <input
          id="name"
          name="name"
          maxLength={200}
          defaultValue={location?.name ?? ""}
          className={inputClass}
          required
          placeholder={location ? undefined : "e.g. Main warehouse, Van 1"}
        />
      </div>
      <div>
        <label htmlFor="type" className={labelClass}>
          Type
        </label>
        <select
          id="type"
          name="type"
          defaultValue={location?.type ?? "warehouse"}
          className={inputClass}
        >
          <option value="warehouse">Warehouse</option>
          <option value="van">Service van</option>
        </select>
      </div>
      <div className="flex items-center gap-2">
        <input
          id="active"
          name="active"
          type="checkbox"
          defaultChecked={location?.active ?? true}
          className="h-4 w-4 rounded border-gray-300"
        />
        <label htmlFor="active" className="text-sm text-gray-700">
          Active (inactive locations are hidden from new movements)
        </label>
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : location ? "Save location" : "Add location"}
      </button>
    </form>
  );
}
