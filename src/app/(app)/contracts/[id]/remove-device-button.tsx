"use client";

import { useState, useTransition } from "react";
import { removeContractDevice } from "../actions";
import { useLocale } from "@/lib/i18n/client";

export function RemoveDeviceButton({ id }: { id: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        className="text-sm text-red-600 underline hover:text-red-700 disabled:opacity-50"
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await removeContractDevice(id);
            if (result.error) setError(result.error);
          });
        }}
      >
        {pending
          ? isAr
            ? "جارٍ الإزالة..."
            : "Removing…"
          : isAr
            ? "إزالة"
            : "Remove"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
