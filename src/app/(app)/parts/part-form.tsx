"use client";

import { useActionState } from "react";
import { createPart, updatePart } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";

const initialState: ActionState = {};

export function PartForm({
  part,
}: {
  part?: {
    id: string;
    name: string;
    partNumber: string;
    manufacturer: string | null;
    unitCostUsd: string | null;
    minStock: number;
    notes: string | null;
  };
}) {
  const [state, formAction, pending] = useActionState(
    part ? updatePart : createPart,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {part && <input type="hidden" name="id" value={part.id} />}
      <div>
        <label htmlFor="name" className={labelClass}>
          Name
        </label>
        <input
          id="name"
          name="name"
          maxLength={200}
          defaultValue={part?.name ?? ""}
          className={inputClass}
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="partNumber" className={labelClass}>
            Part number
          </label>
          <input
            id="partNumber"
            name="partNumber"
            maxLength={120}
            defaultValue={part?.partNumber ?? ""}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label htmlFor="manufacturer" className={labelClass}>
            Manufacturer (optional)
          </label>
          <input
            id="manufacturer"
            name="manufacturer"
            maxLength={200}
            defaultValue={part?.manufacturer ?? ""}
            className={inputClass}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="unitCost" className={labelClass}>
            Unit cost (USD, optional)
          </label>
          <input
            id="unitCost"
            name="unitCost"
            type="number"
            step="0.01"
            min={0}
            defaultValue={part?.unitCostUsd ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="minStock" className={labelClass}>
            Minimum stock
          </label>
          <input
            id="minStock"
            name="minStock"
            type="number"
            min={0}
            defaultValue={part?.minStock ?? 0}
            className={inputClass}
            required
          />
          <p className="mt-1 text-xs text-gray-500">
            The daily digest flags the part when total stock falls to or below
            this.
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="notes" className={labelClass}>
          Notes (optional)
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={2000}
          defaultValue={part?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : part ? "Save part" : "Add part"}
      </button>
    </form>
  );
}
