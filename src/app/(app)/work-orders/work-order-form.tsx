"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createWorkOrder } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import { WORK_ORDER_PRIORITY_LABELS } from "@/lib/work-orders";
import { useLocale } from "@/lib/i18n/client";

type DeviceOption = {
  id: string;
  serialNumber: string;
  manufacturer: string;
  model: string;
  clientName: string;
  siteName: string;
};
const initialState: ActionState = {};

export function WorkOrderForm({ deviceOptions }: { deviceOptions: DeviceOption[] }) {
  const { tr } = useLocale();
  const [state, formAction, pending] = useActionState(
    createWorkOrder,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      <div>
        <label htmlFor="deviceId" className={labelClass}>
          {tr("Device *")}
        </label>
        <select
          id="deviceId"
          name="deviceId"
          required
          className={inputClass}
          defaultValue=""
        >
          <option value="" disabled>
            {tr("Select a device…")}
          </option>
          {deviceOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.manufacturer} {d.model} — SN {d.serialNumber} ({d.clientName},
              {d.siteName})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="priority" className={labelClass}>
          {tr("Priority *")}
        </label>
        <select
          id="priority"
          name="priority"
          required
          defaultValue="normal"
          className={inputClass}
        >
          {Object.entries(WORK_ORDER_PRIORITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {tr(label)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="faultReport" className={labelClass}>
          {tr("Fault report *")}
        </label>
        <textarea
          id="faultReport"
          name="faultReport"
          required
          rows={5}
          maxLength={8000}
          placeholder={tr("What the client reported, symptoms, error messages…")}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">
          {state.success}{" "}
          <Link href="/work-orders" className="underline">
            {tr("View all work orders")}
          </Link>
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? tr("Saving…") : tr("Create work order")}
        </button>
        <Link href="/work-orders" className={buttonSecondaryClass}>
          {tr("Back to list")}
        </Link>
      </div>
    </form>
  );
}
