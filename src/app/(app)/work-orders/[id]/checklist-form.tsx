"use client";

import { useState } from "react";
import { submitPmChecklist } from "../actions";
import {
  buttonClass,
  inputClass,
} from "@/lib/form-state";
import { useQueuedAction } from "@/lib/offline/use-queued-action";
import { PM_RESULT_LABELS } from "@/lib/pm";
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
          <li key={item.itemText} className="rounded border border-gray-100 p-2">
            <p className="text-sm text-gray-800">
              {index + 1}. {item.itemText}
              {item.required && (
                <span className="ml-2 text-xs text-red-500">required</span>
              )}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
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
                  {PM_RESULT_LABELS[value]}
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
                placeholder="Note (optional)"
                maxLength={2000}
                className={inputClass + " h-7 flex-1 min-w-40 py-0 text-xs"}
              />
            </div>
          </li>
        ))}
      </ol>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Recording…" : "Record checklist"}
      </button>
      <p className="text-xs text-gray-500">
        Every required item needs a result before the work order can be
        resolved. Results are stored with the template version and your name.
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
  return (
    <ol className="space-y-1 text-sm">
      {items.map((item, index) => {
        const found = results.find((r) => r.itemText === item.itemText);
        return (
          <li key={item.itemText} className="flex justify-between gap-2 border-b border-gray-100 py-1 last:border-0">
            <span className="text-gray-800">
              {index + 1}. {item.itemText}
            </span>
            <span className="shrink-0 text-gray-600">
              {found ? PM_RESULT_LABELS[found.result] : "No result"}
              {found?.note ? ` — ${found.note}` : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
