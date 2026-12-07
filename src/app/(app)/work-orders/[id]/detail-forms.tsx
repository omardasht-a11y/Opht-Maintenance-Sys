"use client";

import { useActionState, useState } from "react";
import {
  assignWorkOrder,
  changeWorkOrderStatus,
  addWorkOrderNote,
  addWorkOrderTime,
  addWorkOrderPart,
  updateResolution,
} from "../actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { useQueuedAction } from "@/lib/offline/use-queued-action";
import { WORK_ORDER_STATUS_LABELS } from "@/lib/work-orders";
import { useLocale } from "@/lib/i18n/client";
import type { WorkOrderStatus } from "@/db/schema";

const initialState: ActionState = {};

function Feedback({ state }: { state: ActionState }) {
  return (
    <>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}
    </>
  );
}

export function AssignForm({
  workOrderId,
  technicians,
  currentTechnicianId,
}: {
  workOrderId: string;
  technicians: { id: string; name: string }[];
  currentTechnicianId: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    assignWorkOrder,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={workOrderId} />
      <div>
        <label htmlFor="technicianId" className={labelClass}>
          {isAr ? "الفني المكلّف" : "Assigned technician"}
        </label>
        <select
          id="technicianId"
          name="technicianId"
          defaultValue={currentTechnicianId ?? ""}
          className={inputClass}
        >
          <option value="" disabled>
            {isAr ? "اختر فنياً..." : "Select a technician…"}
          </option>
          {technicians.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ التعيين..."
            : "Assigning…"
          : isAr
            ? "تعيين"
            : "Assign"}
      </button>
    </form>
  );
}

export function StatusForm({
  workOrderId,
  nextStatuses,
}: {
  workOrderId: string;
  nextStatuses: WorkOrderStatus[];
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useQueuedAction(
    changeWorkOrderStatus,
    (formData) => ({
      type: "wo_status" as const,
      payload: {
        workOrderId,
        status: formData.get("status"),
        note: formData.get("note") || undefined,
      },
    }),
  );

  if (nextStatuses.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        {isAr
          ? "تمت فوترة أمر العمل هذا واكتملت دورة حياته."
          : "This work order is invoiced; its lifecycle is complete."}
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={workOrderId} />
      <div>
        <label htmlFor="status" className={labelClass}>
          {isAr ? "نقل الحالة إلى" : "Move status to"}
        </label>
        <select id="status" name="status" required className={inputClass} defaultValue="">
          <option value="" disabled>
            {isAr ? "اختر الحالة..." : "Select status…"}
          </option>
          {nextStatuses.map((s) => (
            <option key={s} value={s}>
              {tr(WORK_ORDER_STATUS_LABELS[s])}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="statusNote" className={labelClass}>
          {isAr ? "ملاحظة (اختياري)" : "Note (optional)"}
        </label>
        <input id="statusNote" name="note" maxLength={4000} className={inputClass} />
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ التحديث..."
            : "Updating…"
          : isAr
            ? "تحديث الحالة"
            : "Update status"}
      </button>
    </form>
  );
}

export function NoteForm({ workOrderId }: { workOrderId: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useQueuedAction(
    addWorkOrderNote,
    (formData) => ({
      type: "wo_note" as const,
      payload: { workOrderId, note: formData.get("note") },
    }),
  );

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={workOrderId} />
      <div>
        <label htmlFor="note" className={labelClass}>
          {isAr ? "إضافة ملاحظة" : "Add note"}
        </label>
        <textarea
          id="note"
          name="note"
          required
          rows={2}
          maxLength={4000}
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الإضافة..."
            : "Adding…"
          : isAr
            ? "إضافة ملاحظة"
            : "Add note"}
      </button>
    </form>
  );
}

export function TimeForm({ workOrderId }: { workOrderId: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useQueuedAction(
    addWorkOrderTime,
    (formData) => ({
      type: "wo_time" as const,
      payload: {
        workOrderId,
        minutes: formData.get("minutes"),
        note: formData.get("note") || undefined,
      },
    }),
  );

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={workOrderId} />
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label htmlFor="minutes" className={labelClass}>
            {isAr ? "الدقائق" : "Minutes"}
          </label>
          <input
            id="minutes"
            name="minutes"
            type="number"
            min={1}
            max={1440}
            required
            className={inputClass}
          />
        </div>
        <div className="col-span-2">
          <label htmlFor="timeNote" className={labelClass}>
            {isAr ? "ما تم إنجازه" : "What was done"}
          </label>
          <input id="timeNote" name="note" maxLength={2000} className={inputClass} />
        </div>
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ التسجيل..."
            : "Adding…"
          : isAr
            ? "تسجيل الوقت"
            : "Log time"}
      </button>
    </form>
  );
}

export function PartForm({
  workOrderId,
  catalogParts,
  locations,
}: {
  workOrderId: string;
  catalogParts: { id: string; name: string; partNumber: string; unitCostUsd: string | null }[];
  locations: { id: string; name: string }[];
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useQueuedAction(
    addWorkOrderPart,
    (formData) => ({
      type: "wo_part" as const,
      payload: {
        workOrderId,
        partName: formData.get("partName"),
        quantity: formData.get("quantity"),
        unitCost: formData.get("unitCost"),
        partId: formData.get("partId") || "",
        locationId: formData.get("locationId") || "",
      },
    }),
  );
  const [selectedPartId, setSelectedPartId] = useState("");
  const selectedPart = catalogParts.find((p) => p.id === selectedPartId);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={workOrderId} />
      {selectedPart && <input type="hidden" name="partId" value={selectedPart.id} />}
      <div>
        <label htmlFor="catalogPart" className={labelClass}>
          {isAr ? "من دليل القطع (اختياري)" : "From catalog (optional)"}
        </label>
        <select
          id="catalogPart"
          value={selectedPartId}
          onChange={(e) => setSelectedPartId(e.target.value)}
          className={inputClass}
        >
          <option value="">
            {isAr
              ? "قطعة نصية حرة (بدون خصم من المخزون)"
              : "Free-text part (no stock tracking)"}
          </option>
          {catalogParts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.partNumber})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="partName" className={labelClass}>
          {isAr ? "قطعة الغيار" : "Part"}
        </label>
        <input
          id="partName"
          name="partName"
          required
          maxLength={200}
          className={inputClass}
          key={selectedPartId}
          defaultValue={selectedPart ? selectedPart.name : ""}
          readOnly={Boolean(selectedPart)}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="quantity" className={labelClass}>
            {isAr ? "الكمية" : "Quantity"}
          </label>
          <input
            id="quantity"
            name="quantity"
            type="number"
            min={1}
            required
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="unitCost" className={labelClass}>
            {isAr ? "تكلفة الوحدة (دولار)" : "Unit cost (USD)"}
          </label>
          <input
            id="unitCost"
            name="unitCost"
            type="number"
            step="0.01"
            min={0}
            required
            className={inputClass}
            key={`cost-${selectedPartId}`}
            defaultValue={selectedPart?.unitCostUsd ?? ""}
          />
        </div>
      </div>
      {selectedPart && (
        <div>
          <label htmlFor="locationId" className={labelClass}>
            {isAr ? "صرف المخزون من" : "Consume stock from"}
          </label>
          <select id="locationId" name="locationId" className={inputClass}>
            <option value="">
              {isAr ? "عدم الخصم من المخزون" : "Do not touch stock"}
            </option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            {isAr
              ? "اختيار موقع يسجل حركة صرف مخزون مرتبطة بأمر العمل هذا."
              : "Choosing a location records a consumption movement in the stock ledger for this work order."}
          </p>
        </div>
      )}
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الإضافة..."
            : "Adding…"
          : isAr
            ? "إضافة قطعة"
            : "Add part"}
      </button>
    </form>
  );
}

export function ResolutionForm({
  workOrderId,
  currentNotes,
}: {
  workOrderId: string;
  currentNotes: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, formAction, pending] = useActionState(
    updateResolution,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="id" value={workOrderId} />
      <div>
        <label htmlFor="resolutionNotes" className={labelClass}>
          {isAr ? "ملاحظات الحل والإصلاح" : "Resolution notes"}
        </label>
        <textarea
          id="resolutionNotes"
          name="resolutionNotes"
          rows={3}
          maxLength={8000}
          defaultValue={currentNotes ?? ""}
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الحفظ..."
            : "Saving…"
          : isAr
            ? "حفظ ملاحظات الحل"
            : "Save resolution"}
      </button>
    </form>
  );
}
