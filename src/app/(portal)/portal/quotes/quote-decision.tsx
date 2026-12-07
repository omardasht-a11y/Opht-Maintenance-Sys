"use client";

import { useActionState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { decideRepairQuote } from "./actions";
import { inputClass, type ActionState } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const INITIAL: ActionState = {};

export function QuoteDecisionControls({ quoteId }: { quoteId: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(decideRepairQuote, INITIAL);

  return (
    <form
      action={action}
      className="mt-4 space-y-2.5 border-t border-slate-200 pt-3.5 dark:border-slate-800"
    >
      <input type="hidden" name="quoteId" value={quoteId} />
      <input
        name="note"
        maxLength={1000}
        placeholder={
          isAr
            ? "رقم أمر الشراء (PO) أو ملاحظة اختيارية..."
            : "Optional PO number or comment..."
        }
        className={inputClass}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          name="decision"
          value="approved"
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0D655E] disabled:opacity-50"
        >
          <CheckCircle2 className="h-4 w-4" />
          {isAr ? "اعتماد عرض السعر" : "Approve quote"}
        </button>
        <button
          type="submit"
          name="decision"
          value="rejected"
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <XCircle className="h-4 w-4" />
          {isAr ? "رفض" : "Reject"}
        </button>
      </div>
      {state.error && <p className="text-xs text-rose-600">{state.error}</p>}
      {state.success && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400">
          {isAr ? "تم تسجيل قرارك بنجاح." : state.success}
        </p>
      )}
    </form>
  );
}
