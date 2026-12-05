"use client";

import { useActionState } from "react";
import {
  addPortalTicketComment,
  changePortalTicketStatus,
} from "../../../actions";
import type { ActionState } from "@/lib/form-state";
import { buttonClass, buttonSecondaryClass, inputClass } from "@/lib/form-state";
import type { TicketStatus } from "@/db/schema";

export function PortalTicketActions({
  ticketId,
  status,
}: {
  ticketId: string;
  status: TicketStatus;
}) {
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
      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-medium text-gray-900">Add a comment</h2>
        <form action={commentAction} className="mt-3 space-y-2">
          <input type="hidden" name="ticketId" value={ticketId} />
          <textarea
            name="body"
            required
            rows={3}
            maxLength={5000}
            className={inputClass}
            placeholder="Add details for our service team"
          />
          {commentState.error && (
            <p className="text-sm text-red-600">{commentState.error}</p>
          )}
          {commentState.success && (
            <p className="text-sm text-green-700">{commentState.success}</p>
          )}
          <button type="submit" disabled={commentPending} className={buttonClass}>
            {commentPending ? "Adding…" : "Add comment"}
          </button>
        </form>
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-medium text-gray-900">Ticket actions</h2>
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
                Reopen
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
                Close ticket
              </button>
            )}
            {!canReopen && !canClose && (
              <p className="text-sm text-gray-500">No actions available.</p>
            )}
          </div>
          <p className="text-xs text-gray-500">
            Close a ticket when the problem is solved to your satisfaction;
            reopen it if the issue comes back.
          </p>
          {statusState.error && (
            <p className="text-sm text-red-600">{statusState.error}</p>
          )}
          {statusState.success && (
            <p className="text-sm text-green-700">{statusState.success}</p>
          )}
        </form>
      </section>
    </div>
  );
}
