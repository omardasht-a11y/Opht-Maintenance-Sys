"use client";

import { useActionState, useState } from "react";
import {
  approvePortalUser,
  createPortalInvite,
  revokePortalInvite,
} from "./actions";
import type { ActionState } from "@/lib/form-state";
import { buttonClass, buttonSecondaryClass, inputClass, labelClass } from "@/lib/form-state";

export function ApproveButton({
  userId,
  needsClient,
  clientOptions,
}: {
  userId: string;
  needsClient: boolean;
  clientOptions: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(
    approvePortalUser,
    {} as ActionState,
  );
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="userId" value={userId} />
      {needsClient && (
        <select name="clientId" required className={inputClass}>
          <option value="">Assign client…</option>
          {clientOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <button type="submit" disabled={pending} className={buttonSecondaryClass}>
        {pending ? "Approving…" : "Approve"}
      </button>
      {state.error && (
        <p className="text-xs text-red-600">{state.error}</p>
      )}
    </form>
  );
}

export function RevokeButton({ inviteId }: { inviteId: string }) {
  const [state, action, pending] = useActionState(
    revokePortalInvite,
    {} as ActionState,
  );
  return (
    <form action={action}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <button type="submit" disabled={pending} className={buttonSecondaryClass}>
        {pending ? "Revoking…" : "Revoke"}
      </button>
      {state.error && (
        <p className="mt-1 text-xs text-red-600">{state.error}</p>
      )}
    </form>
  );
}

export function InviteForm({
  clientOptions,
}: {
  clientOptions: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(
    createPortalInvite,
    {} as ActionState,
  );
  const [copied, setCopied] = useState<string | null>(null);

  const link = state.success?.startsWith("Invite created:")
    ? state.success.replace("Invite created: ", "").split(" (valid")[0]
    : null;

  return (
    <form action={action} className="mt-3 space-y-3">
      <div>
        <label htmlFor="invite-client" className={labelClass}>
          Client
        </label>
        <select id="invite-client" name="clientId" required className={inputClass}>
          <option value="">Select a client…</option>
          {clientOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="invite-email" className={labelClass}>
          Email (optional)
        </label>
        <input
          id="invite-email"
          name="email"
          type="email"
          className={inputClass}
          placeholder="Restrict the invite to this address"
        />
      </div>
      <div>
        <label htmlFor="invite-days" className={labelClass}>
          Valid for (days)
        </label>
        <input
          id="invite-days"
          name="expires_in_days"
          type="number"
          min={1}
          max={90}
          defaultValue={14}
          className={inputClass}
        />
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {link && (
        <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm">
          <p className="font-medium text-green-800">Invite link</p>
          <code className="mt-1 block break-all text-xs text-green-900">
            {link}
          </code>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(link);
              setCopied("Copied");
            }}
            className="mt-2 text-xs font-medium text-green-800 underline"
          >
            Copy link
          </button>
          {copied && <span className="ml-2 text-xs text-green-700">{copied}</span>}
        </div>
      )}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Creating…" : "Create invite"}
      </button>
    </form>
  );
}
