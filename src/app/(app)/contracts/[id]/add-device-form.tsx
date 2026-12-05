"use client";

import { useActionState } from "react";
import { addContractDevice } from "../actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";

const initialState: ActionState = {};

export function AddDeviceForm({
  contractId,
  devices,
  defaultFee,
}: {
  contractId: string;
  devices: { id: string; label: string }[];
  defaultFee: string;
}) {
  const [state, formAction, pending] = useActionState(
    addContractDevice,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="contractId" value={contractId} />
      <div className="min-w-64 grow">
        <label htmlFor="deviceId" className={labelClass}>
          Device
        </label>
        <select id="deviceId" name="deviceId" className={inputClass} required>
          <option value="" disabled>
            Select a device of this client
          </option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      <div className="w-40">
        <label htmlFor="periodicFee" className={labelClass}>
          Fee per interval (USD)
        </label>
        <input
          id="periodicFee"
          name="periodicFee"
          type="number"
          step="0.01"
          min={0}
          defaultValue={defaultFee}
          className={inputClass}
          required
        />
      </div>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Adding…" : "Add device"}
      </button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}
    </form>
  );
}
