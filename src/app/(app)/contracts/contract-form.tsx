"use client";

import { useActionState } from "react";
import { createContract, updateContract } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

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
    coverageTier?: string;
    slaResponseHours?: number;
    slaResolutionHours?: number;
    notes: string | null;
  };
  clients: ClientOption[];
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    contract ? updateContract : createContract,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {contract && <input type="hidden" name="id" value={contract.id} />}
      <div>
        <label htmlFor="clientId" className={labelClass}>
          {isAr ? "العميل" : "Client"}
        </label>
        <select
          id="clientId"
          name="clientId"
          defaultValue={contract?.clientId ?? ""}
          className={inputClass}
          required
        >
          <option value="" disabled>
            {isAr ? "اختر العميل" : "Select a client"}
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
          {isAr ? "عنوان العقد" : "Title"}
        </label>
        <input
          id="title"
          name="title"
          maxLength={200}
          defaultValue={contract?.title ?? ""}
          className={inputClass}
          placeholder={
            isAr
              ? "مثال: عقد الصيانة الوقائية السنوي 2027"
              : "e.g. Annual preventive maintenance 2027"
          }
          required
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="startDate" className={labelClass}>
            {isAr ? "تاريخ البدء" : "Start date"}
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
            {isAr ? "تاريخ الانتهاء (اختياري)" : "End date (optional)"}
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="billingIntervalMonths" className={labelClass}>
            {isAr ? "دورة الفوترة (بالأشهر)" : "Billing interval (months)"}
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
            {isAr ? "الرسوم الدورية الافتراضية (دولار)" : "Default periodic fee (USD)"}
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
          <p className="mt-1 text-xs text-slate-500">
            {isAr
              ? "تُحتسب لكل جهاز مشمول عن كل دورة فوترة، ويمكن تخصيصها لكل جهاز."
              : "Charged per covered device, per interval. Devices can override it."}
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="laborRate" className={labelClass}>
          {isAr
            ? "تخصيص أجر العمل (دولار/ساعة، اختياري)"
            : "Labor rate override (USD/hour, optional)"}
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
        <p className="mt-1 text-xs text-slate-500">
          {isAr
            ? "عند تحديده، تُفوتر ساعات العمل لأجهزة هذا العقد بهذا السعر بدلاً من السعر الافتراضي."
            : "When set, labor on this contract's devices is billed at this rate instead of the default labor rate."}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="coverageTier" className={labelClass}>
            {isAr ? "مستوى التغطية" : "Coverage tier"}
          </label>
          <select
            id="coverageTier"
            name="coverageTier"
            defaultValue={contract?.coverageTier ?? "pm_only"}
            className={inputClass}
          >
            <option value="pm_only">
              {isAr ? "صيانة وقائية فقط (PM)" : "PM only"}
            </option>
            <option value="labor_pm">
              {isAr ? "عمل هندسي + صيانة وقائية" : "Labor + PM"}
            </option>
            <option value="comprehensive">
              {isAr ? "شامل (قطع غيار + عمل + صيانة وقائية)" : "Comprehensive (Parts + Labor + PM)"}
            </option>
          </select>
        </div>
        <div>
          <label htmlFor="slaResponseHours" className={labelClass}>
            {isAr ? "زمن الاستجابة SLA (ساعة)" : "SLA response (hours)"}
          </label>
          <input
            id="slaResponseHours"
            name="slaResponseHours"
            type="number"
            min={1}
            max={720}
            defaultValue={contract?.slaResponseHours ?? 24}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="slaResolutionHours" className={labelClass}>
            {isAr ? "زمن الإصلاح SLA (ساعة)" : "SLA resolution (hours)"}
          </label>
          <input
            id="slaResolutionHours"
            name="slaResolutionHours"
            type="number"
            min={1}
            max={2160}
            defaultValue={contract?.slaResolutionHours ?? 72}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label htmlFor="notes" className={labelClass}>
          {isAr ? "ملاحظات (اختياري)" : "Notes (optional)"}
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

      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-emerald-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الحفظ..."
            : "Saving…"
          : contract
            ? isAr
              ? "حفظ العقد"
              : "Save contract"
            : isAr
              ? "إنشاء العقد"
              : "Create contract"}
      </button>
    </form>
  );
}
