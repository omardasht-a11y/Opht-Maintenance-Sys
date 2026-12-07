"use client";

import { useState } from "react";
import { submitPmChecklist } from "../actions";
import {
  buttonClass,
  inputClass,
} from "@/lib/form-state";
import { useQueuedAction } from "@/lib/offline/use-queued-action";
import { PM_RESULT_LABELS } from "@/lib/pm";
import { useLocale } from "@/lib/i18n/client";
import type { PmResult } from "@/db/schema";

export type ChecklistItemView = {
  itemText: string;
  required: boolean;
};

export type ChecklistResultView = {
  itemText: string;
  result: PmResult;
  note: string | null;
};

type Draft = { result: PmResult; note: string };

export function PmChecklistForm({
  workOrderId,
  items,
  existing,
}: {
  workOrderId: string;
  items: ChecklistItemView[];
  existing: ChecklistResultView[];
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useQueuedAction(
    submitPmChecklist,
    (formData) => ({
      type: "wo_checklist" as const,
      payload: {
        workOrderId,
        results: formData.get("results"),
      },
    }),
  );
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const initial: Record<string, Draft> = {};
    for (const item of items) {
      const found = existing.find((r) => r.itemText === item.itemText);
      initial[item.itemText] = {
        result: found?.result ?? (item.required ? "pass" : "na"),
        note: found?.note ?? "",
      };
    }
    return initial;
  });

  const payload = items.map((item) => ({
    itemText: item.itemText,
    result: drafts[item.itemText]?.result ?? "na",
    note: drafts[item.itemText]?.note || undefined,
  }));

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={workOrderId} />
      <input type="hidden" name="results" value={JSON.stringify(payload)} />

      <ol className="space-y-2">
        {items.map((item, index) => (
          <li key={item.itemText} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
            <p className="text-sm text-slate-800 dark:text-slate-100">
              {index + 1}. {item.itemText}
              {item.required && (
                <span className="ms-2 text-xs text-rose-500">
                  {isAr ? "مطلوب" : "required"}
                </span>
              )}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
              {(["pass", "fail", "na"] as PmResult[]).map((value) => (
                <label key={value} className="flex items-center gap-1">
                  <input
                    type="radio"
                    name={`result-${index}`}
                    checked={drafts[item.itemText]?.result === value}
                    onChange={() =>
                      setDrafts((prev) => ({
                        ...prev,
                        [item.itemText]: {
                          result: value,
                          note: prev[item.itemText]?.note ?? "",
                        },
                      }))
                    }
                  />
                  {tr(PM_RESULT_LABELS[value])}
                </label>
              ))}
              <input
                value={drafts[item.itemText]?.note ?? ""}
                onChange={(e) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [item.itemText]: {
                      result: prev[item.itemText]?.result ?? "na",
                      note: e.target.value,
                    },
                  }))
                }
                placeholder={isAr ? "ملاحظة (اختياري)" : "Note (optional)"}
                maxLength={2000}
                className={inputClass + " h-7 flex-1 min-w-40 py-0 text-xs"}
              />
            </div>
          </li>
        ))}
      </ol>

      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-emerald-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ التسجيل..."
            : "Recording…"
          : isAr
            ? "تسجيل قائمة الفحص"
            : "Record checklist"}
      </button>
      <p className="text-xs text-slate-500">
        {isAr
          ? "يجب تسجيل نتيجة لكل بند مطلوب قبل إمكانية حل أمر العمل. تُحفظ النتائج مع رقم نسخة القالب واسمك."
          : "Every required item needs a result before the work order can be resolved. Results are stored with the template version and your name."}
      </p>
    </form>
  );
}

export function PmChecklistReadonly({
  items,
  results,
}: {
  items: ChecklistItemView[];
  results: ChecklistResultView[];
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  return (
    <ol className="space-y-1 text-sm">
      {items.map((item, index) => {
        const found = results.find((r) => r.itemText === item.itemText);
        return (
          <li key={item.itemText} className="flex justify-between gap-2 border-b border-slate-100 py-1.5 last:border-0 dark:border-slate-800">
            <span className="text-slate-800 dark:text-slate-200">
              {index + 1}. {item.itemText}
            </span>
            <span className="shrink-0 text-slate-600 dark:text-slate-300">
              {found
                ? tr(PM_RESULT_LABELS[found.result])
                : isAr
                  ? "لا توجد نتيجة"
                  : "No result"}
              {found?.note ? ` — ${found.note}` : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
