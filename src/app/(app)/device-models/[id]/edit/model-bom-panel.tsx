"use client";

import { useActionState, useTransition } from "react";
import { Package, Plus, Trash2 } from "lucide-react";
import {
  addModelCompatiblePart,
  removeModelCompatiblePart,
} from "../../actions";
import {
  buttonClass,
  inputClass,
  labelClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const INITIAL: ActionState = {};

export function ModelBomPanel({
  modelId,
  linkedParts,
  allParts,
}: {
  modelId: string;
  linkedParts: {
    bomId: string;
    partId: string;
    name: string;
    partNumber: string;
    note: string | null;
  }[];
  allParts: { id: string; name: string; partNumber: string }[];
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(addModelCompatiblePart, INITIAL);
  const [removing, startTransition] = useTransition();

  const linkedIds = new Set(linkedParts.map((p) => p.partId));
  const available = allParts.filter((p) => !linkedIds.has(p.id));

  return (
    <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
      <div className="flex items-center gap-2">
        <Package className="h-4 w-4 text-[#0F766E]" />
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {isAr
            ? `قطع الغيار المتوافقة (BOM) (${linkedParts.length})`
            : `Compatible spare parts (BOM) (${linkedParts.length})`}
        </h3>
      </div>

      {linkedParts.length > 0 ? (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {linkedParts.map((p) => (
            <li
              key={p.bomId}
              className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
            >
              <div>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {p.name}
                </span>
                <span className="ms-2 font-mono text-xs text-slate-500">
                  {p.partNumber}
                </span>
                {p.note && (
                  <span className="ms-2 text-xs text-slate-400">· {p.note}</span>
                )}
              </div>
              <button
                type="button"
                disabled={removing}
                onClick={() =>
                  startTransition(async () => {
                    await removeModelCompatiblePart(p.bomId, modelId);
                  })
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/15"
                aria-label={isAr ? "إزالة" : "Remove"}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          {isAr
            ? "لم يتم ربط قطع غيار متوافقة لهذا الطراز بعد."
            : "No compatible spare parts linked to this model yet."}
        </p>
      )}

      {available.length > 0 && (
        <form action={action} className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="modelId" value={modelId} />
          <div className="min-w-56 flex-1">
            <label htmlFor="bom-part" className={labelClass}>
              {isAr ? "إضافة قطعة غيار متوافقة" : "Link compatible part"}
            </label>
            <select id="bom-part" name="partId" required className={inputClass}>
              <option value="">
                {isAr ? "اختر قطعة غيار..." : "Select a spare part..."}
              </option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.partNumber})
                </option>
              ))}
            </select>
          </div>
          <div className="w-48">
            <label htmlFor="bom-note" className={labelClass}>
              {isAr ? "ملاحظة (اختياري)" : "Note (optional)"}
            </label>
            <input
              id="bom-note"
              name="note"
              maxLength={200}
              placeholder={isAr ? "مثال: كل 500 ساعة" : "e.g. Replace every 500h"}
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={pending} className={buttonClass}>
            <Plus className="h-4 w-4" />
            {isAr ? "ربط" : "Link"}
          </button>
        </form>
      )}
      {state.error && <p className="mt-2 text-xs text-rose-600">{state.error}</p>}
    </div>
  );
}
