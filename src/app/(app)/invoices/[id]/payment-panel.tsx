"use client";

import { useActionState } from "react";
import { CreditCard } from "lucide-react";
import { recordInvoicePayment } from "../actions";
import {
  buttonClass,
  inputClass,
  labelClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const INITIAL: ActionState = {};

const METHOD_LABELS: Record<string, { en: string; ar: string }> = {
  bank_transfer: { en: "Bank transfer", ar: "تحويل بنكي" },
  cash: { en: "Cash", ar: "نقدي" },
  check: { en: "Check", ar: "شيك" },
  card: { en: "Card / POS", ar: "بطاقة بنكية" },
  other: { en: "Other", ar: "أخرى" },
};

export type PaymentRow = {
  id: string;
  amountUsd: string;
  method: string;
  reference: string | null;
  paidOn: string;
  note: string | null;
  recordedByName: string | null;
};

export function InvoicePaymentPanel({
  invoiceId,
  invoiceStatus,
  totalUsd,
  payments,
  canWrite,
}: {
  invoiceId: string;
  invoiceStatus: string;
  totalUsd: number;
  payments: PaymentRow[];
  canWrite: boolean;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const cur = isAr ? "دولار" : "USD";
  const [state, action, pending] = useActionState(recordInvoicePayment, INITIAL);

  const paidTotal = payments.reduce((s, p) => s + Number(p.amountUsd), 0);
  const remaining = Math.max(0, Math.round((totalUsd - paidTotal) * 100) / 100);
  const pct = totalUsd > 0 ? Math.min(100, Math.round((paidTotal / totalUsd) * 100)) : 0;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Progress bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0B1526]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {isAr ? "المحصّل:" : "Collected:"}{" "}
            <span className="font-mono text-emerald-600 dark:text-emerald-400">
              {paidTotal.toFixed(2)} {cur}
            </span>
          </span>
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {isAr ? "المتبقي:" : "Remaining:"}{" "}
            <span className="font-mono text-amber-600 dark:text-amber-400">
              {remaining.toFixed(2)} {cur}
            </span>
          </span>
          <span className="font-mono text-slate-500">{pct}%</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-[#0F766E] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Payment history */}
      {payments.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="min-w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-[#0B1526]">
                <th className="px-4 py-2.5 text-start">{isAr ? "التاريخ" : "Date"}</th>
                <th className="px-4 py-2.5 text-start">{isAr ? "طريقة السداد" : "Method"}</th>
                <th className="px-4 py-2.5 text-start">{isAr ? "المرجع" : "Reference"}</th>
                <th className="px-4 py-2.5 text-end">{isAr ? "المبلغ" : "Amount"}</th>
                <th className="px-4 py-2.5 text-start">{isAr ? "سُجل بواسطة" : "By"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                    {p.paidOn}
                  </td>
                  <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                    {METHOD_LABELS[p.method]?.[locale] ?? p.method}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-500">
                    {p.reference ?? "—"}
                    {p.note ? ` · ${p.note}` : ""}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-end font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {Number(p.amountUsd).toFixed(2)} {cur}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {p.recordedByName ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          {isAr
            ? "لم يتم تسجيل أي دفعات جزئية أو كاملة بعد."
            : "No partial or full payments recorded yet."}
        </p>
      )}

      {/* Record new payment form */}
      {canWrite && invoiceStatus !== "void" && remaining > 0 && (
        <form
          action={action}
          className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800"
        >
          <input type="hidden" name="invoiceId" value={invoiceId} />
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="pay-amount" className={labelClass}>
                {isAr ? `المبلغ (${cur})` : "Amount (USD)"}
              </label>
              <input
                id="pay-amount"
                name="amountUsd"
                type="number"
                step="0.01"
                min={0.01}
                defaultValue={remaining.toFixed(2)}
                required
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="pay-method" className={labelClass}>
                {isAr ? "طريقة السداد" : "Method"}
              </label>
              <select
                id="pay-method"
                name="method"
                defaultValue="bank_transfer"
                className={inputClass}
              >
                {Object.entries(METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {isAr ? v.ar : v.en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pay-date" className={labelClass}>
                {isAr ? "تاريخ السداد" : "Paid on"}
              </label>
              <input
                id="pay-date"
                name="paidOn"
                type="date"
                defaultValue={today}
                required
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="pay-ref" className={labelClass}>
                {isAr ? "رقم المرجع / الحوالة" : "Reference / TXN #"}
              </label>
              <input
                id="pay-ref"
                name="reference"
                maxLength={120}
                placeholder="TRF-2026-8841"
                className={inputClass}
              />
            </div>
          </div>

          {state.error && <p className="text-xs text-rose-600">{state.error}</p>}
          {state.success && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              {isAr ? "تم تسجيل الدفعة بنجاح." : state.success}
            </p>
          )}

          <button type="submit" disabled={pending} className={buttonClass}>
            <CreditCard className="h-4 w-4" />
            {pending
              ? isAr
                ? "جارٍ التسجيل..."
                : "Recording..."
              : isAr
                ? "تسجيل دفعة"
                : "Record payment"}
          </button>
        </form>
      )}
    </div>
  );
}
