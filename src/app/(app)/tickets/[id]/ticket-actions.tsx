"use client";

import { useActionState } from "react";
import {
  addTicketComment,
  changeTicketStatus,
  convertTicketToWorkOrder,
} from "../actions";
import type { ActionState } from "@/lib/form-state";
import {
  buttonClass,
  buttonSecondaryClass,
  inputClass,
  labelClass,
} from "@/lib/form-state";
import { TICKET_STATUS_LABELS } from "@/lib/tickets";
import { useLocale } from "@/lib/i18n/client";
import type { TicketStatus } from "@/db/schema";

type DeviceOption = { id: string; label: string };

const NEXT_STATUSES: Record<TicketStatus, TicketStatus[]> = {
  open: ["in_progress", "resolved", "closed"],
  in_progress: ["resolved", "closed"],
  resolved: ["closed", "open"],
  closed: ["open"],
};

export function TicketActions({
  ticketId,
  status,
  hasWorkOrder,
  deviceOptions,
}: {
  ticketId: string;
  status: TicketStatus;
  hasWorkOrder: boolean;
  deviceOptions: DeviceOption[];
}) {
  const { locale, tr } = useLocale();
  const isAr = locale === "ar";
  const [commentState, commentAction, commentPending] = useActionState(
    addTicketComment,
    {} as ActionState,
  );
  const [statusState, statusAction, statusPending] = useActionState(
    changeTicketStatus,
    {} as ActionState,
  );
  const [convertState, convertAction, convertPending] = useActionState(
    convertTicketToWorkOrder,
    {} as ActionState,
  );

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1A2D]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {isAr ? "تغيير الحالة" : "Change status"}
        </h2>
        <form action={statusAction} className="mt-3 space-y-2">
          <input type="hidden" name="ticketId" value={ticketId} />
          <div className="flex flex-wrap gap-2">
            {NEXT_STATUSES[status].map((s) => (
              <button
                key={s}
                type="submit"
                name="status"
                value={s}
                disabled={statusPending}
                className={buttonSecondaryClass}
              >
                {tr(TICKET_STATUS_LABELS[s])}
              </button>
            ))}
          </div>
          {statusState.error && (
            <p className="text-sm text-rose-600">{statusState.error}</p>
          )}
          {statusState.success && (
            <p className="text-sm text-emerald-700">{statusState.success}</p>
          )}
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1A2D]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {isAr ? "إضافة تعليق" : "Add comment"}
        </h2>
        <form action={commentAction} className="mt-3 space-y-2">
          <input type="hidden" name="ticketId" value={ticketId} />
          <textarea
            name="body"
            required
            rows={3}
            maxLength={5000}
            className={inputClass}
            placeholder={
              isAr
                ? "سيظهر هذا التعليق للعميل في بوابة العملاء"
                : "Visible to the client in the portal"
            }
          />
          {commentState.error && (
            <p className="text-sm text-rose-600">{commentState.error}</p>
          )}
          {commentState.success && (
            <p className="text-sm text-emerald-700">{commentState.success}</p>
          )}
          <button type="submit" disabled={commentPending} className={buttonClass}>
            {commentPending
              ? isAr
                ? "جارٍ الإضافة..."
                : "Adding…"
              : isAr
                ? "إضافة تعليق"
                : "Add comment"}
          </button>
        </form>
      </section>

      {!hasWorkOrder && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1A2D]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? "تحويل إلى أمر عمل" : "Convert to work order"}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? "ينشئ أمر عمل مرتبطاً بهذه التذكرة وينقل التذكرة إلى قيد التنفيذ. حل أمر العمل يغلق التذكرة تلقائياً."
              : "Creates a work order linked to this ticket and moves the ticket to in progress. Resolving the work order resolves the ticket."}
          </p>
          <form action={convertAction} className="mt-3 space-y-3">
            <input type="hidden" name="ticketId" value={ticketId} />
            <div>
              <label htmlFor="convert-device" className={labelClass}>
                {isAr ? "الجهاز" : "Device"}
              </label>
              <select
                id="convert-device"
                name="deviceId"
                required
                className={inputClass}
              >
                <option value="">
                  {isAr ? "اختر جهازاً..." : "Select a device…"}
                </option>
                {deviceOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="convert-priority" className={labelClass}>
                {isAr ? "الأولوية" : "Priority"}
              </label>
              <select
                id="convert-priority"
                name="priority"
                defaultValue="normal"
                className={inputClass}
              >
                <option value="low">{isAr ? "منخفضة" : "Low"}</option>
                <option value="normal">{isAr ? "عادية" : "Normal"}</option>
                <option value="high">{isAr ? "مرتفعة" : "High"}</option>
                <option value="urgent">{isAr ? "عاجلة" : "Urgent"}</option>
              </select>
            </div>
            <div>
              <label htmlFor="convert-fault" className={labelClass}>
                {isAr ? "تقرير العطل" : "Fault report"}
              </label>
              <textarea
                id="convert-fault"
                name="faultReport"
                required
                rows={3}
                maxLength={5000}
                className={inputClass}
                placeholder={
                  isAr ? "وصف العطل في الجهاز" : "What is wrong with the device"
                }
              />
            </div>
            {convertState.error && (
              <p className="text-sm text-rose-600">{convertState.error}</p>
            )}
            {convertState.success && (
              <p className="text-sm text-emerald-700">{convertState.success}</p>
            )}
            <button
              type="submit"
              disabled={convertPending}
              className={buttonClass}
            >
              {convertPending
                ? isAr
                  ? "جارٍ التحويل..."
                  : "Converting…"
                : isAr
                  ? "تحويل إلى أمر عمل"
                  : "Convert"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
