"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createDevice, updateDevice } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import {
  DEVICE_OWNERSHIP_LABELS,
  DEVICE_RISK_CLASS_LABELS,
  DEVICE_STATUS_LABELS,
} from "@/lib/labels";
import { AlertBanner } from "@/components/ui/card";
import {
  DeviceModelPreview,
  type DeviceModelOption,
} from "@/components/ui/device-model-preview";
import type { Device } from "@/db/schema";
import { useLocale } from "@/lib/i18n/client";

type SiteOption = { id: string; name: string; clientName: string };
const initialState: ActionState = {};

export function DeviceForm({
  device,
  modelOptions,
  siteOptions,
}: {
  device?: Device;
  modelOptions: DeviceModelOption[];
  siteOptions: SiteOption[];
}) {
  const { tr } = useLocale();
  const [selectedModelId, setSelectedModelId] = useState(
    device?.modelId ?? "",
  );
  const selectedModel = modelOptions.find((m) => m.id === selectedModelId);
  const [state, formAction, pending] = useActionState(
    device ? updateDevice : createDevice,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-6">
      {device && <input type="hidden" name="id" value={device.id} />}

      {/* Section 1: Identification & Status */}
      <div className="space-y-4">
        <h3 className="border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {tr("Identification & status")}
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="modelId" className={labelClass}>
              {tr("Device model *")}
            </label>
            <select
              id="modelId"
              name="modelId"
              required
              value={selectedModelId}
              onChange={(e) => setSelectedModelId(e.target.value)}
              className={inputClass}
            >
              <option value="" disabled>
                {tr("Select a model…")}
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
              {tr("Site *")}
            </label>
            <select
              id="siteId"
              name="siteId"
              required
              defaultValue={device?.siteId ?? ""}
              className={inputClass}
            >
              <option value="" disabled>
                {tr("Select a site…")}
              </option>
              {siteOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.clientName} — {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <DeviceModelPreview model={selectedModel} />

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="serialNumber" className={labelClass}>
              {tr("Serial number *")}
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
            <label htmlFor="assetTag" className={labelClass}>
              {tr("Asset ID / Tag")}
            </label>
            <input
              id="assetTag"
              name="assetTag"
              maxLength={80}
              placeholder="EQ-OPHT-001"
              defaultValue={device?.assetTag ?? ""}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="status" className={labelClass}>
              {tr("Status *")}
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
                  {tr(label)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="udi" className={labelClass}>
              {tr("UDI (Unique Device Identifier)")}
            </label>
            <input
              id="udi"
              name="udi"
              maxLength={120}
              placeholder="(01)00884838001234(21)SN..."
              defaultValue={device?.udi ?? ""}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="softwareVersion" className={labelClass}>
              {tr("Software / firmware version")}
            </label>
            <input
              id="softwareVersion"
              name="softwareVersion"
              maxLength={80}
              placeholder="v4.2.1"
              defaultValue={device?.softwareVersion ?? ""}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Location & Risk Classification */}
      <div className="space-y-4">
        <h3 className="border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {tr("Location & risk classification")}
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="department" className={labelClass}>
              {tr("Department")}
            </label>
            <input
              id="department"
              name="department"
              maxLength={120}
              placeholder="OR Suite / Retina Clinic"
              defaultValue={device?.department ?? ""}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="roomLocation" className={labelClass}>
              {tr("Room / bay")}
            </label>
            <input
              id="roomLocation"
              name="roomLocation"
              maxLength={120}
              placeholder="Room 304"
              defaultValue={device?.roomLocation ?? ""}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="riskClass" className={labelClass}>
              {tr("Regulatory risk class")}
            </label>
            <select
              id="riskClass"
              name="riskClass"
              defaultValue={device?.riskClass ?? ""}
              className={inputClass}
            >
              <option value="">{tr("Not specified")}</option>
              {Object.entries(DEVICE_RISK_CLASS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {tr(label)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ownershipType" className={labelClass}>
              {tr("Ownership type")}
            </label>
            <select
              id="ownershipType"
              name="ownershipType"
              defaultValue={device?.ownershipType ?? ""}
              className={inputClass}
            >
              <option value="">{tr("Not specified")}</option>
              {Object.entries(DEVICE_OWNERSHIP_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {tr(label)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section 3: Lifecycle & Procurement */}
      <div className="space-y-4">
        <h3 className="border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {tr("Lifecycle & procurement")}
        </h3>

        <div>
          <label htmlFor="supplierVendor" className={labelClass}>
            {tr("Supplier / vendor")}
          </label>
          <input
            id="supplierVendor"
            name="supplierVendor"
            maxLength={160}
            defaultValue={device?.supplierVendor ?? ""}
            className={inputClass}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="purchaseDate" className={labelClass}>
              {tr("Purchase date")}
            </label>
            <input
              id="purchaseDate"
              name="purchaseDate"
              type="date"
              defaultValue={device?.purchaseDate ?? ""}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="installationDate" className={labelClass}>
              {tr("Installation date")}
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
              {tr("Warranty until")}
            </label>
            <input
              id="warrantyUntil"
              name="warrantyUntil"
              type="date"
              defaultValue={device?.warrantyUntil ?? ""}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="endOfSupportDate" className={labelClass}>
              {tr("End of support (EOS)")}
            </label>
            <input
              id="endOfSupportDate"
              name="endOfSupportDate"
              type="date"
              defaultValue={device?.endOfSupportDate ?? ""}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="notes" className={labelClass}>
          {tr("Notes")}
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

      {state.error && <AlertBanner tone="error">{state.error}</AlertBanner>}
      {state.success && (
        <AlertBanner tone="success">{state.success}</AlertBanner>
      )}

      <div className="flex flex-wrap gap-2.5 pt-1">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending
            ? tr("Saving…")
            : device
              ? tr("Save changes")
              : tr("Register device")}
        </button>
        <Link href="/devices" className={buttonSecondaryClass}>
          {tr("Back to list")}
        </Link>
      </div>
    </form>
  );
}
