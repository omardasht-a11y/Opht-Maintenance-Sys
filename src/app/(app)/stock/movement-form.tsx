"use client";

import { useActionState, useState } from "react";
import { ArrowLeftRight, Boxes } from "lucide-react";
import { recordMovement, transferStock } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function MovementForm({
  parts,
  locations,
}: {
  parts: { id: string; name: string; partNumber: string }[];
  locations: { id: string; name: string; type: string }[];
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [mode, setMode] = useState<"movement" | "transfer">("movement");

  const [moveState, moveAction, movePending] = useActionState(
    recordMovement,
    initialState,
  );
  const [transferState, transferAction, transferPending] = useActionState(
    transferStock,
    initialState,
  );

  const state = mode === "transfer" ? transferState : moveState;
  const pending = mode === "transfer" ? transferPending : movePending;

  const locLabel = (l: { name: string; type: string }) =>
    `${l.name} (${
      l.type === "warehouse"
        ? isAr
          ? "مستودع"
          : "warehouse"
        : isAr
          ? "سيارة صيانة"
          : "van"
    })`;

  return (
    <div className="space-y-5">
      {/* Mode switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-[#0B1526]">
        <button
          type="button"
          onClick={() => setMode("movement")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            mode === "movement"
              ? "bg-[#0B2545] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
          }`}
        >
          <Boxes className="h-3.5 w-3.5" />
          {isAr ? "توريد / صرف / تسوية" : "Receipt / Consumption / Adjustment"}
        </button>
        <button
          type="button"
          onClick={() => setMode("transfer")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            mode === "transfer"
              ? "bg-[#0F766E] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
          }`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          {isAr ? "تحويل بين المواقع (مستودع ↔ سيارة)" : "Transfer (Warehouse ↔ Van)"}
        </button>
      </div>

      <form
        action={mode === "transfer" ? transferAction : moveAction}
        className="max-w-xl space-y-4"
      >
        <div>
          <label htmlFor="partId" className={labelClass}>
            {isAr ? "قطعة الغيار" : "Part"}
          </label>
          <select id="partId" name="partId" className={inputClass} required>
            <option value="">{isAr ? "اختر قطعة غيار..." : "Choose a part…"}</option>
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.partNumber})
              </option>
            ))}
          </select>
        </div>

        {mode === "movement" ? (
          <>
            <div>
              <label htmlFor="locationId" className={labelClass}>
                {isAr ? "موقع المخزون" : "Location"}
              </label>
              <select
                id="locationId"
                name="locationId"
                className={inputClass}
                required
              >
                <option value="">
                  {isAr ? "اختر موقعاً..." : "Choose a location…"}
                </option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locLabel(l)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="type" className={labelClass}>
                {isAr ? "نوع الحركة" : "Movement type"}
              </label>
              <select id="type" name="type" className={inputClass} required>
                <option value="receipt">
                  {isAr ? "توريد (إدخال مخزون)" : "Receipt (stock in)"}
                </option>
                <option value="consumption">
                  {isAr ? "صرف (إخراج مخزون)" : "Consumption (stock out)"}
                </option>
                <option value="adjustment">
                  {isAr
                    ? "تسوية جرد (تعديل موجب أو سالب)"
                    : "Adjustment (signed correction)"}
                </option>
              </select>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fromLocationId" className={labelClass}>
                {isAr ? "من موقع (المصدر)" : "From location (source)"}
              </label>
              <select
                id="fromLocationId"
                name="fromLocationId"
                className={inputClass}
                required
              >
                <option value="">
                  {isAr ? "اختر المصدر..." : "Choose source…"}
                </option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locLabel(l)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="toLocationId" className={labelClass}>
                {isAr ? "إلى موقع (الوجهة)" : "To location (destination)"}
              </label>
              <select
                id="toLocationId"
                name="toLocationId"
                className={inputClass}
                required
              >
                <option value="">
                  {isAr ? "اختر الوجهة..." : "Choose destination…"}
                </option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {locLabel(l)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="quantity" className={labelClass}>
              {isAr ? "الكمية" : "Quantity"}
            </label>
            <input
              id="quantity"
              name="quantity"
              type="number"
              min={mode === "transfer" ? 1 : undefined}
              className={inputClass}
              required
            />
            {mode === "movement" && (
              <p className="mt-1 text-xs text-slate-500">
                {isAr
                  ? "التوريد والصرف يأخذان رقماً موجباً؛ أما التسوية فتأخذ فرقاً بإشارة (مثال: -2)."
                  : "Receipts and consumptions take a positive count; adjustments take a signed delta (e.g. -2)."}
              </p>
            )}
          </div>
          {mode === "movement" && (
            <div>
              <label htmlFor="unitCost" className={labelClass}>
                {isAr
                  ? "تكلفة الوحدة (للتوريد فقط، اختياري)"
                  : "Unit cost (receipts only, optional)"}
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
          )}
        </div>

        {/* Lot / Batch & Expiry Tracking */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lotNumber" className={labelClass}>
              {isAr ? "رقم التشغيلة / الدفعة (Lot #)" : "Lot / batch number (optional)"}
            </label>
            <input
              id="lotNumber"
              name="lotNumber"
              maxLength={80}
              placeholder="LOT-2026-A4"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="expiryDate" className={labelClass}>
              {isAr ? "تاريخ انتهاء الصلاحية (اختياري)" : "Expiry date (optional)"}
            </label>
            <input
              id="expiryDate"
              name="expiryDate"
              type="date"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="note" className={labelClass}>
            {isAr ? "ملاحظة (اختياري)" : "Note (optional)"}
          </label>
          <textarea
            id="note"
            name="note"
            rows={2}
            maxLength={2000}
            className={inputClass}
          />
        </div>

        {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
        {state.success && (
          <p className="text-sm text-emerald-700 dark:text-emerald-400">
            {mode === "transfer"
              ? isAr
                ? "تم تحويل المخزون بنجاح."
                : state.success
              : isAr
                ? "تم تسجيل حركة المخزون بنجاح."
                : state.success}
          </p>
        )}

        <button type="submit" disabled={pending} className={buttonClass}>
          {pending
            ? isAr
              ? "جارٍ التنفيذ..."
              : "Recording…"
            : mode === "transfer"
              ? isAr
                ? "تنفيذ التحويل"
                : "Transfer stock"
              : isAr
                ? "تسجيل الحركة"
                : "Record movement"}
        </button>
      </form>
    </div>
  );
}
