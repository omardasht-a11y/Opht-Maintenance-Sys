"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createPortalDevice } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import {
  DEVICE_CATEGORY_LABELS,
  DEVICE_OWNERSHIP_LABELS,
  DEVICE_RISK_CLASS_LABELS,
  DEVICE_STATUS_LABELS,
} from "@/lib/labels";
import { AlertBanner } from "@/components/ui/card";
import {
  DeviceModelPreview,
  type DeviceModelOption,
} from "@/components/ui/device-model-preview";
import { useLocale } from "@/lib/i18n/client";

type SiteOption = { id: string; name: string };

const initialState: ActionState = {};

export function PortalDeviceForm({
  modelOptions,
  siteOptions,
}: {
  modelOptions: DeviceModelOption[];
  siteOptions: SiteOption[];
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [modelMode, setModelMode] = useState<"existing" | "custom">(
    modelOptions.length > 0 ? "existing" : "custom",
  );
  const [selectedModelId, setSelectedModelId] = useState("");
  const selectedModel = modelOptions.find((m) => m.id === selectedModelId);
  const [state, formAction, pending] = useActionState(
    createPortalDevice,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="modelMode" value={modelMode} />

      {/* Section 1: Identification & Status */}
      <div className="space-y-4">
        <h3 className="border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {tr("Identification & status")}
        </h3>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={labelClass}>{tr("Device model *")}</span>
          {modelOptions.length > 0 && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setModelMode("existing")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  modelMode === "existing"
                    ? "bg-white text-[#0B2545] shadow-2xs dark:bg-[#13315C] dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                }`}
              >
                {isAr ? "من الكتالوج" : "From catalog"}
              </button>
              <button
                type="button"
                onClick={() => setModelMode("custom")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  modelMode === "custom"
                    ? "bg-white text-[#0B2545] shadow-2xs dark:bg-[#13315C] dark:text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                }`}
              >
                {isAr ? "موديل جديد" : "New model"}
              </button>
            </div>
          )}
        </div>

        {modelMode === "existing" ? (
          <div>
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
            <DeviceModelPreview model={selectedModel} />
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="manufacturer" className={labelClass}>
                  {tr("Manufacturer *")}
                </label>
                <input
                  id="manufacturer"
                  name="manufacturer"
                  required
                  maxLength={120}
                  placeholder={
                    isAr ? "مثال: Alcon أو Carl Zeiss" : "e.g. Alcon, Carl Zeiss"
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="modelName" className={labelClass}>
                  {tr("Model *")}
                </label>
                <input
                  id="modelName"
                  name="modelName"
                  required
                  maxLength={120}
                  placeholder={
                    isAr ? "مثال: Centurion Vision" : "e.g. Centurion Vision"
                  }
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label htmlFor="category" className={labelClass}>
                {tr("Category *")}
              </label>
              <select
                id="category"
                name="category"
                defaultValue="other"
                className={inputClass}
              >
                {Object.entries(DEVICE_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {tr(label)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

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
              placeholder="SN-2026-001"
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
              defaultValue="in_service"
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

        <div className="grid gap-4 sm:grid-cols-3">
          {siteOptions.length > 0 ? (
            <div>
              <label htmlFor="siteId" className={labelClass}>
                {tr("Site *")}
              </label>
              <select
                id="siteId"
                name="siteId"
                required
                defaultValue={siteOptions[0]?.id ?? ""}
                className={inputClass}
              >
                {siteOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor="newSiteName" className={labelClass}>
                {tr("Site name *")}
              </label>
              <input
                id="newSiteName"
                name="newSiteName"
                required
                maxLength={200}
                defaultValue={isAr ? "العيادة الرئيسية" : "Main Clinic"}
                className={inputClass}
              />
            </div>
          )}
          <div>
            <label htmlFor="department" className={labelClass}>
              {tr("Department")}
            </label>
            <input
              id="department"
              name="department"
              maxLength={120}
              placeholder={isAr ? "غرفة العمليات / الشبكية" : "OR Suite / Retina"}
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
              placeholder={isAr ? "غرفة 304" : "Room 304"}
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
              defaultValue=""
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
              defaultValue=""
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
          placeholder={
            isAr
              ? "أي ملاحظات إضافية لفريق الصيانة"
              : "Any extra notes for the maintenance team"
          }
          className={inputClass}
        />
      </div>

      {state.error && <AlertBanner tone="error">{state.error}</AlertBanner>}
      {state.success && (
        <AlertBanner tone="success">
          {isAr
            ? "تم تسجيل الجهاز بنجاح وأصبح مرئياً لفريق الصيانة."
            : state.success}{" "}
          <Link href="/portal/devices" className="font-semibold underline">
            {isAr ? "عرض أجهزتنا" : "View our devices"}
          </Link>
        </AlertBanner>
      )}

      <div className="flex flex-wrap gap-2.5 pt-1">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? tr("Saving…") : tr("Register device")}
        </button>
        <Link href="/portal/devices" className={buttonSecondaryClass}>
          {tr("Back to list")}
        </Link>
      </div>
    </form>
  );
}
