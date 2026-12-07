"use client";

import { useActionState, useState } from "react";
import {
  approvePortalUser,
  createPortalInvite,
  revokePortalInvite,
} from "./actions";
import type { ActionState } from "@/lib/form-state";
import { buttonClass, buttonSecondaryClass, inputClass, labelClass } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

export function ApproveButton({
  userId,
  needsClient,
  clientOptions,
}: {
  userId: string;
  needsClient: boolean;
  clientOptions: { id: string; name: string }[];
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(
    approvePortalUser,
    {} as ActionState,
  );
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="userId" value={userId} />
      {needsClient && (
        <select name="clientId" required className={inputClass}>
          <option value="">{isAr ? "تعيين العميل..." : "Assign client…"}</option>
          {clientOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <button type="submit" disabled={pending} className={buttonSecondaryClass}>
        {pending
          ? isAr
            ? "جارٍ الاعتماد..."
            : "Approving…"
          : isAr
            ? "اعتماد الحساب"
            : "Approve"}
      </button>
      {state.error && (
        <p className="text-xs text-rose-600">{state.error}</p>
      )}
    </form>
  );
}

export function CopyInviteButton({ inviteUrl }: { inviteUrl: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(inviteUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className={buttonSecondaryClass}
    >
      {copied
        ? isAr
          ? "تم النسخ ✓"
          : "Copied ✓"
        : isAr
          ? "نسخ الرابط"
          : "Copy link"}
    </button>
  );
}

export function RevokeButton({ inviteId }: { inviteId: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(
    revokePortalInvite,
    {} as ActionState,
  );
  return (
    <form action={action}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <button type="submit" disabled={pending} className={buttonSecondaryClass}>
        {pending
          ? isAr
            ? "جارٍ الإلغاء..."
            : "Revoking…"
          : isAr
            ? "إلغاء الدعوة"
            : "Revoke"}
      </button>
      {state.error && (
        <p className="mt-1 text-xs text-rose-600">{state.error}</p>
      )}
    </form>
  );
}

export function InviteForm({
  clientOptions,
}: {
  clientOptions: { id: string; name: string }[];
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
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
          {isAr ? "العميل" : "Client"}
        </label>
        <select id="invite-client" name="clientId" required className={inputClass}>
          <option value="">{isAr ? "اختر العميل..." : "Select a client…"}</option>
          {clientOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="invite-email" className={labelClass}>
          {isAr ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}
        </label>
        <input
          id="invite-email"
          name="email"
          type="email"
          className={inputClass}
          placeholder={
            isAr
              ? "قصر الدعوة على هذا البريد الإلكتروني فقط"
              : "Restrict the invite to this address"
          }
        />
      </div>
      <div>
        <label htmlFor="invite-days" className={labelClass}>
          {isAr ? "صلاحية الرابط (بالأيام)" : "Valid for (days)"}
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
      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {link && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
          <p className="font-medium text-emerald-700 dark:text-emerald-300">
            {isAr ? "رابط الدعوة" : "Invite link"}
          </p>
          <code className="mt-1 block break-all text-xs text-emerald-900 dark:text-emerald-200">
            {link}
          </code>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(link);
              setCopied(isAr ? "تم النسخ" : "Copied");
            }}
            className="mt-2 text-xs font-medium text-emerald-700 underline dark:text-emerald-300"
          >
            {isAr ? "نسخ الرابط" : "Copy link"}
          </button>
          {copied && (
            <span className="ms-2 text-xs text-emerald-600 dark:text-emerald-300">
              {copied}
            </span>
          )}
        </div>
      )}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? isAr
            ? "جارٍ الإنشاء..."
            : "Creating…"
          : isAr
            ? "إنشاء دعوة"
            : "Create invite"}
      </button>
    </form>
  );
}
