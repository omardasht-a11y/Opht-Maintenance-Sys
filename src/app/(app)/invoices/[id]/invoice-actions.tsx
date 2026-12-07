"use client";

import { useState, useTransition } from "react";
import { markInvoicePaid, voidInvoice } from "../actions";
import { buttonSecondaryClass } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

export function InvoiceActions({
  invoiceId,
  status,
}: {
  invoiceId: string;
  status: string;
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmingVoid, setConfirmingVoid] = useState(false);

  function run(
    action: (id: string) => Promise<{ error?: string; success?: string }>,
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action(invoiceId);
      if (result.error) setError(result.error);
    });
  }

  if (status !== "issued") return null;

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        disabled={pending}
        className={buttonSecondaryClass}
        onClick={() => run(markInvoicePaid)}
      >
        {isAr ? "تحديد كمدفوعة" : "Mark as paid"}
      </button>
      {confirmingVoid ? (
        <>
          <span className="text-xs text-slate-600">
            {tr("Void this invoice? Its work orders become billable again.")}
          </span>
          <button
            type="button"
            disabled={pending}
            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            onClick={() => run(voidInvoice)}
          >
            {pending
              ? isAr
                ? "جارٍ الإلغاء…"
                : "Voiding…"
              : isAr
                ? "نعم، إلغاء الفاتورة"
                : "Yes, void it"}
          </button>
          <button
            type="button"
            className="text-xs text-slate-600 underline"
            onClick={() => setConfirmingVoid(false)}
          >
            {tr("Cancel")}
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={pending}
          className="text-xs font-medium text-rose-600 underline hover:text-rose-700 disabled:opacity-50"
          onClick={() => setConfirmingVoid(true)}
        >
          {tr("Void")}
        </button>
      )}
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
