"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createDevice, updateDevice } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import { DEVICE_STATUS_LABELS } from "@/lib/labels";
import type { Device } from "@/db/schema";

type ModelOption = { id: string; manufacturer: string; model: string };
type SiteOption = { id: string; name: string; clientName: string };
const initialState: ActionState = {};

export function DeviceForm({
  device,
  modelOptions,
  siteOptions,
}: {
  device?: Device;
  modelOptions: ModelOption[];
  siteOptions: SiteOption[];
}) {
  const [state, formAction, pending] = useActionState(
    device ? updateDevice : createDevice,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {device && <input type="hidden" name="id" value={device.id} />}

      <div>
        <label htmlFor="modelId" className={labelClass}>
          Device model *
        </label>
        <select
          id="modelId"
          name="modelId"
          required
          defaultValue={device?.modelId ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Select a model…
          </option>
          {modelOptions.map((m) => (
            <option key={m.id} value={m.id}>
              {m.manufacturer} {m.model}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="siteId" className={labelClass}>
          Site *
        </label>
        <select
          id="siteId"
          name="siteId"
          required
          defaultValue={device?.siteId ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            Select a site…
          </option>
          {siteOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.clientName} — {s.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="serialNumber" className={labelClass}>
          Serial number *
        </label>
        <input
          id="serialNumber"
          name="serialNumber"
          required
          maxLength={120}
          defaultValue={device?.serialNumber}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="status" className={labelClass}>
          Status *
        </label>
        <select
          id="status"
          name="status"
          required
          defaultValue={device?.status ?? "in_service"}
          className={inputClass}
        >
          {Object.entries(DEVICE_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="installationDate" className={labelClass}>
            Installation date
          </label>
          <input
            id="installationDate"
            name="installationDate"
            type="date"
            defaultValue={device?.installationDate ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="warrantyUntil" className={labelClass}>
            Warranty until
          </label>
          <input
            id="warrantyUntil"
            name="warrantyUntil"
            type="date"
            defaultValue={device?.warrantyUntil ?? ""}
            className={inputClass}
          />
        </div>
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
          defaultValue={device?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Saving…" : device ? "Save changes" : "Register device"}
        </button>
        <Link href="/devices" className={buttonSecondaryClass}>
          Back to list
        </Link>
      </div>
    </form>
  );
}
