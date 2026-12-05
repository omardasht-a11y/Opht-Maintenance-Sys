"use client";

import { useActionState } from "react";
import { recordMovement } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";

const initialState: ActionState = {};

export function MovementForm({
  parts,
  locations,
}: {
  parts: { id: string; name: string; partNumber: string }[];
  locations: { id: string; name: string; type: string }[];
}) {
  const [state, formAction, pending] = useActionState(
    recordMovement,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      <div>
        <label htmlFor="partId" className={labelClass}>
          Part
        </label>
        <select id="partId" name="partId" className={inputClass} required>
          <option value="">Choose a part…</option>
          {parts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.partNumber})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="locationId" className={labelClass}>
          Location
        </label>
        <select id="locationId" name="locationId" className={inputClass} required>
          <option value="">Choose a location…</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} ({l.type === "warehouse" ? "warehouse" : "van"})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="type" className={labelClass}>
          Movement type
        </label>
        <select id="type" name="type" className={inputClass} required>
          <option value="receipt">Receipt (stock in)</option>
          <option value="consumption">Consumption (stock out)</option>
          <option value="adjustment">Adjustment (signed correction)</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="quantity" className={labelClass}>
            Quantity
          </label>
          <input
            id="quantity"
            name="quantity"
            type="number"
            className={inputClass}
            required
          />
          <p className="mt-1 text-xs text-gray-500">
            Receipts and consumptions take a positive count; adjustments take a
            signed delta (e.g. -2).
          </p>
        </div>
        <div>
          <label htmlFor="unitCost" className={labelClass}>
            Unit cost (receipts only, optional)
          </label>
          <input
            id="unitCost"
            name="unitCost"
            type="number"
            step="0.01"
            min={0}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label htmlFor="note" className={labelClass}>
          Note (optional)
        </label>
        <textarea id="note" name="note" rows={2} maxLength={2000} className={inputClass} />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Recording…" : "Record movement"}
      </button>
    </form>
  );
}
