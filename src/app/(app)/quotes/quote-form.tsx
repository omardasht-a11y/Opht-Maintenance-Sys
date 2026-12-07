"use client";

import { useActionState, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createRepairQuote } from "./actions";
import {
  buttonClass,
  buttonSecondaryClass,
  inputClass,
  labelClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const INITIAL: ActionState = {};

type LineDraft = { description: string; qty: string; unitPriceUsd: string };

export function QuoteForm({
  devices,
  taxRatePercent,
}: {
  devices: { id: string; label: string }[];
  taxRatePercent: number;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const cur = isAr ? "دولار" : "USD";
  const [state, action, pending] = useActionState(createRepairQuote, INITIAL);
  const [lines, setLines] = useState<LineDraft[]>([
    { description: "", qty: "1", unitPriceUsd: "" },
  ]);

  const totals = useMemo(() => {
    const subtotal =
      Math.round(
        lines.reduce(
          (s, l) => s + (Number(l.qty) || 0) * (Number(l.unitPriceUsd) || 0),
          0,
        ) * 100,
      ) / 100;
    const tax = Math.round(((subtotal * taxRatePercent) / 100) * 100) / 100;
    return { subtotal, tax, total: Math.round((subtotal + tax) * 100) / 100 };
  }, [lines, taxRatePercent]);

  const validUntilDefault = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  })();

  const serializedItems = JSON.stringify(
    lines
      .filter((l) => l.description.trim())
      .map((l) => ({
        description: l.description.trim(),
        qty: Number(l.qty) || 1,
        unitPriceUsd: Number(l.unitPriceUsd) || 0,
      })),
  );

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="items" value={serializedItems} />

      <div>
        <label htmlFor="deviceId" className={labelClass}>
          {isAr ? "الجهاز *" : "Device *"}
        </label>
        <select id="deviceId" name="deviceId" required className={inputClass}>
          <option value="">
            {isAr ? "اختر الجهاز..." : "Select a device..."}
          </option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="title" className={labelClass}>
            {isAr ? "عنوان عرض السعر *" : "Quote title *"}
          </label>
          <input
            id="title"
            name="title"
            required
            maxLength={200}
            placeholder={
              isAr
                ? "مثال: استبدال قبضة الفاكو ومعايرة الجهاز"
                : "e.g. Phaco handpiece replacement & calibration"
            }
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="validUntil" className={labelClass}>
            {isAr ? "صالح حتى" : "Valid until"}
          </label>
          <input
            id="validUntil"
            name="validUntil"
            type="date"
            defaultValue={validUntilDefault}
            className={inputClass}
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className={labelClass}>
            {isAr ? "بنود عرض السعر *" : "Quote line items *"}
          </span>
          <button
            type="button"
            onClick={() =>
              setLines((prev) => [
                ...prev,
                { description: "", qty: "1", unitPriceUsd: "" },
              ])
            }
            className={buttonSecondaryClass}
          >
            <Plus className="h-4 w-4" />
            {isAr ? "إضافة بند" : "Add item"}
          </button>
        </div>

        {lines.map((line, i) => (
          <div
            key={i}
            className="flex flex-wrap items-end gap-2.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
          >
            <div className="min-w-56 flex-1">
              <label className="mb-1 block text-xs text-slate-500">
                {isAr ? "الوصف" : "Description"}
              </label>
              <input
                value={line.description}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((x, j) =>
                      j === i ? { ...x, description: e.target.value } : x,
                    ),
                  )
                }
                required
                className={inputClass}
              />
            </div>
            <div className="w-24">
              <label className="mb-1 block text-xs text-slate-500">
                {isAr ? "الكمية" : "Qty"}
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                value={line.qty}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((x, j) =>
                      j === i ? { ...x, qty: e.target.value } : x,
                    ),
                  )
                }
                required
                className={inputClass}
              />
            </div>
            <div className="w-32">
              <label className="mb-1 block text-xs text-slate-500">
                {isAr ? `السعر (${cur})` : "Unit price (USD)"}
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={line.unitPriceUsd}
                onChange={(e) =>
                  setLines((prev) =>
                    prev.map((x, j) =>
                      j === i ? { ...x, unitPriceUsd: e.target.value } : x,
                    ),
                  )
                }
                required
                className={inputClass}
              />
            </div>
            <button
              type="button"
              disabled={lines.length === 1}
              onClick={() =>
                setLines((prev) => prev.filter((_, j) => j !== i))
              }
              className="mb-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/15 disabled:opacity-30"
              aria-label={isAr ? "حذف" : "Remove"}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-[#0B1526]">
        <div className="flex justify-between">
          <span className="text-slate-600 dark:text-slate-300">
            {isAr ? "المجموع الفرعي" : "Subtotal"}
          </span>
          <span className="font-mono">
            {totals.subtotal.toFixed(2)} {cur}
          </span>
        </div>
        <div className="mt-1 flex justify-between">
          <span className="text-slate-600 dark:text-slate-300">
            {isAr
              ? `الضريبة (${taxRatePercent.toFixed(2)}%)`
              : `VAT (${taxRatePercent.toFixed(2)}%)`}
          </span>
          <span className="font-mono">
            {totals.tax.toFixed(2)} {cur}
          </span>
        </div>
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 font-bold dark:border-slate-800">
          <span>{isAr ? "الإجمالي" : "Total"}</span>
          <span className="font-mono text-[#0F766E]">
            {totals.total.toFixed(2)} {cur}
          </span>
        </div>
      </div>

      <div>
        <label htmlFor="notes" className={labelClass}>
          {isAr ? "ملاحظات للعميل (اختياري)" : "Notes for client (optional)"}
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={4000}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الإرسال..."
            : "Sending..."
          : isAr
            ? "إرسال عرض السعر للعميل"
            : "Send quote to client"}
      </button>
    </form>
  );
}
