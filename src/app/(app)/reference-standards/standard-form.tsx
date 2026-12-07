"use client";

import { useActionState } from "react";
import {
  createReferenceStandard,
  updateReferenceStandard,
} from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function ReferenceStandardForm({
  standard,
}: {
  standard?: {
    id: string;
    name: string;
    serialNumber: string | null;
    certificateNumber: string;
    certificateExpiry: string;
    notes: string | null;
  };
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    standard ? updateReferenceStandard : createReferenceStandard,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {standard && <input type="hidden" name="id" value={standard.id} />}
      <div>
        <label htmlFor="name" className={labelClass}>
          {isAr ? "اسم جهاز القياس المرجعي" : "Instrument name"}
        </label>
        <input
          id="name"
          name="name"
          maxLength={200}
          defaultValue={standard?.name ?? ""}
          className={inputClass}
          required
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="serialNumber" className={labelClass}>
            {isAr ? "الرقم التسلسلي (اختياري)" : "Serial number (optional)"}
          </label>
          <input
            id="serialNumber"
            name="serialNumber"
            maxLength={120}
            defaultValue={standard?.serialNumber ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="certificateNumber" className={labelClass}>
            {isAr ? "رقم الشهادة" : "Certificate number"}
          </label>
          <input
            id="certificateNumber"
            name="certificateNumber"
            maxLength={120}
            defaultValue={standard?.certificateNumber ?? ""}
            className={inputClass}
            required
          />
        </div>
      </div>
      <div>
        <label htmlFor="certificateExpiry" className={labelClass}>
          {isAr ? "تاريخ انتهاء الشهادة" : "Certificate expiry"}
        </label>
        <input
          id="certificateExpiry"
          name="certificateExpiry"
          type="date"
          defaultValue={standard?.certificateExpiry ?? ""}
          className={inputClass}
          required
        />
      </div>
      <div>
        <label htmlFor="notes" className={labelClass}>
          {isAr ? "ملاحظات (اختياري)" : "Notes (optional)"}
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          maxLength={2000}
          defaultValue={standard?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-emerald-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الحفظ..."
            : "Saving…"
          : standard
            ? isAr
              ? "حفظ المعيار"
              : "Save standard"
            : isAr
              ? "إضافة المعيار"
              : "Add standard"}
      </button>
    </form>
  );
}
