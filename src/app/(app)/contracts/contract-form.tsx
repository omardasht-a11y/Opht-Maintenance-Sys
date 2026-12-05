"use client";

import { useActionState } from "react";
import { createContract, updateContract } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";

const initialState: ActionState = {};

export type ClientOption = { id: string; name: string };

export function ContractForm({
  contract,
  clients,
}: {
  contract?: {
    id: string;
    clientId: string;
    title: string;
    startDate: string;
    endDate: string | null;
    billingIntervalMonths: number;
    defaultPeriodicFeeUsd: string;
    laborRateUsd: string | null;
    notes: string | null;
  };
  clients: ClientOption[];
}) {
  const [state, formAction, pending] = useActionState(
    contract ? updateContract : createContract,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {contract && <input type="hidden" name="id" value={contract.id} />}
      <div>
        <label htmlFor="clientId" className={labelClass}>
          Client
        </label>
        <select
          id="clientId"
          name="clientId"
          defaultValue={contract?.clientId ?? ""}
          className={inputClass}
          required
        >
          <option value="" disabled>
            Select a client
          </option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="title" className={labelClass}>
          Title
        </label>
        <input
          id="title"
          name="title"
          maxLength={200}
          defaultValue={contract?.title ?? ""}
          className={inputClass}
          placeholder="e.g. Annual preventive maintenance 2027"
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="startDate" className={labelClass}>
            Start date
          </label>
          <input
            id="startDate"
            name="startDate"
            type="date"
            defaultValue={contract?.startDate ?? ""}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label htmlFor="endDate" className={labelClass}>
            End date (optional)
          </label>
          <input
            id="endDate"
            name="endDate"
            type="date"
            defaultValue={contract?.endDate ?? ""}
            className={inputClass}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="billingIntervalMonths" className={labelClass}>
            Billing interval (months)
          </label>
          <input
            id="billingIntervalMonths"
            name="billingIntervalMonths"
            type="number"
            min={1}
            max={60}
            defaultValue={contract?.billingIntervalMonths ?? 12}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label htmlFor="defaultPeriodicFee" className={labelClass}>
            Default periodic fee (USD)
          </label>
          <input
            id="defaultPeriodicFee"
            name="defaultPeriodicFee"
            type="number"
            step="0.01"
            min={0}
            defaultValue={contract?.defaultPeriodicFeeUsd ?? "0"}
            className={inputClass}
            required
          />
          <p className="mt-1 text-xs text-gray-500">
            Charged per covered device, per interval. Devices can override it.
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="laborRate" className={labelClass}>
          Labor rate override (USD/hour, optional)
        </label>
        <input
          id="laborRate"
          name="laborRate"
          type="number"
          step="0.01"
          min={0}
          defaultValue={contract?.laborRateUsd ?? ""}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-gray-500">
          When set, labor on this contract&apos;s devices is billed at this
          rate instead of the default labor rate.
        </p>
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
          defaultValue={contract?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : contract ? "Save contract" : "Create contract"}
      </button>
    </form>
  );
}
