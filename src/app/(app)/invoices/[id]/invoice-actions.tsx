"use client";

import { useState, useTransition } from "react";
import { markInvoicePaid, voidInvoice } from "../actions";
import { buttonSecondaryClass } from "@/lib/form-state";

export function InvoiceActions({
  invoiceId,
  status,
}: {
  invoiceId: string;
  status: string;
}) {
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
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={pending}
        className={buttonSecondaryClass}
        onClick={() => run(markInvoicePaid)}
      >
        Mark as paid
      </button>
      {confirmingVoid ? (
        <>
          <span className="text-sm text-gray-600">
            Void this invoice? Its work orders become billable again.
          </span>
          <button
            type="button"
            disabled={pending}
            className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            onClick={() => run(voidInvoice)}
          >
            {pending ? "Voiding…" : "Yes, void it"}
          </button>
          <button
            type="button"
            className="text-sm text-gray-600 underline"
            onClick={() => setConfirmingVoid(false)}
          >
            Cancel
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={pending}
          className="text-sm text-red-600 underline hover:text-red-700 disabled:opacity-50"
          onClick={() => setConfirmingVoid(true)}
        >
          Void
        </button>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
