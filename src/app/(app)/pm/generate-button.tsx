"use client";

import { useActionState } from "react";
import { generatePmWorkOrder } from "./actions";
import { buttonClass, type ActionState } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function GeneratePmButton({ scheduleId }: { scheduleId: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    generatePmWorkOrder,
    initialState,
  );

  return (
    <form action={formAction} className="inline-flex flex-col items-end gap-1">
      <input type="hidden" name="scheduleId" value={scheduleId} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الإنشاء..."
            : "Generating…"
          : isAr
            ? "إنشاء أمر عمل"
            : "Generate work order"}
      </button>
      {state.error && (
        <span className="text-xs text-red-600">{state.error}</span>
      )}
      {state.success && (
        <span className="text-xs text-green-700">{state.success}</span>
      )}
    </form>
  );
}
