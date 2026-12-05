"use client";

import { useActionState } from "react";
import {
  createReferenceStandard,
  updateReferenceStandard,
} from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";

const initialState: ActionState = {};

export function ReferenceStandardForm({
  standard,
}: {
  standard?: {
    id: string;
    name: string;
    serialNumber: string | null;
    certificateNumber: string;
    certificateExpiry: string;
    notes: string | null;
  };
}) {
  const [state, formAction, pending] = useActionState(
    standard ? updateReferenceStandard : createReferenceStandard,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {standard && <input type="hidden" name="id" value={standard.id} />}
      <div>
        <label htmlFor="name" className={labelClass}>
          Instrument name
        </label>
        <input
          id="name"
          name="name"
          maxLength={200}
          defaultValue={standard?.name ?? ""}
          className={inputClass}
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="serialNumber" className={labelClass}>
            Serial number (optional)
          </label>
          <input
            id="serialNumber"
            name="serialNumber"
            maxLength={120}
            defaultValue={standard?.serialNumber ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="certificateNumber" className={labelClass}>
            Certificate number
          </label>
          <input
            id="certificateNumber"
            name="certificateNumber"
            maxLength={120}
            defaultValue={standard?.certificateNumber ?? ""}
            className={inputClass}
            required
          />
        </div>
      </div>
      <div>
        <label htmlFor="certificateExpiry" className={labelClass}>
          Certificate expiry
        </label>
        <input
          id="certificateExpiry"
          name="certificateExpiry"
          type="date"
          defaultValue={standard?.certificateExpiry ?? ""}
          className={inputClass}
          required
        />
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
          defaultValue={standard?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : standard ? "Save standard" : "Add standard"}
      </button>
    </form>
  );
}
