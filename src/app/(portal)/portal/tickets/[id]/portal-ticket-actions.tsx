"use client";

import { useActionState } from "react";
import {
  addPortalTicketComment,
  changePortalTicketStatus,
} from "../../../actions";
import type { ActionState } from "@/lib/form-state";
import { buttonClass, buttonSecondaryClass, inputClass } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";
import type { TicketStatus } from "@/db/schema";

export function PortalTicketActions({
  ticketId,
  status,
}: {
  ticketId: string;
  status: TicketStatus;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [commentState, commentAction, commentPending] = useActionState(
    addPortalTicketComment,
    {} as ActionState,
  );
  const [statusState, statusAction, statusPending] = useActionState(
    changePortalTicketStatus,
    {} as ActionState,
  );

  const canClose = status !== "closed";
  const canReopen = status === "resolved" || status === "closed";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1A2D]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {isAr ? "إضافة تعليق" : "Add a comment"}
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
                ? "أضف أي تفاصيل إضافية لفريق الصيانة"
                : "Add details for our service team"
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

      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1A2D]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {isAr ? "إجراءات التذكرة" : "Ticket actions"}
        </h2>
        <form action={statusAction} className="mt-3 space-y-2">
          <input type="hidden" name="ticketId" value={ticketId} />
          <div className="flex flex-wrap gap-2">
            {canReopen && (
              <button
                type="submit"
                name="status"
                value="open"
                disabled={statusPending}
                className={buttonSecondaryClass}
              >
                {isAr ? "إعادة فتح التذكرة" : "Reopen"}
              </button>
            )}
            {canClose && (
              <button
                type="submit"
                name="status"
                value="closed"
                disabled={statusPending}
                className={buttonSecondaryClass}
              >
                {isAr ? "إغلاق التذكرة" : "Close ticket"}
              </button>
            )}
            {!canReopen && !canClose && (
              <p className="text-sm text-slate-500">
                {isAr ? "لا توجد إجراءات متاحة." : "No actions available."}
              </p>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? "أغلق التذكرة بعد التأكد من حل المشكلة؛ ويمكنك إعادة فتحها إذا تكرر العطل."
              : "Close a ticket when the problem is solved to your satisfaction; reopen it if the issue comes back."}
          </p>
          {statusState.error && (
            <p className="text-sm text-rose-600">{statusState.error}</p>
          )}
          {statusState.success && (
            <p className="text-sm text-emerald-700">{statusState.success}</p>
          )}
        </form>
      </section>
    </div>
  );
}
