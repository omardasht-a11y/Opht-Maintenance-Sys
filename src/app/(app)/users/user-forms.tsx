"use client";

import { useActionState, useState } from "react";
import {
  createStaffUser,
  resetStaffPassword,
  toggleStaffActive,
  updateStaffPhone,
  updateStaffRole,
} from "./actions";
import type { ActionState } from "@/lib/form-state";
import { useLocale } from "@/lib/i18n/client";

const INITIAL: ActionState = {};

export function CreateStaffUserForm() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(createStaffUser, INITIAL);

  return (
    <form
      action={action}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1A2D]"
    >
      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        {isAr ? "إضافة مستخدم للفريق" : "Add staff user"}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label
            htmlFor="staff-name"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {isAr ? "الاسم الكامل" : "Full name"}
          </label>
          <input
            id="staff-name"
            name="name"
            required
            maxLength={120}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-[#0B1526]"
          />
        </div>
        <div>
          <label
            htmlFor="staff-email"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {isAr ? "البريد الإلكتروني" : "Email"}
          </label>
          <input
            id="staff-email"
            name="email"
            type="email"
            required
            maxLength={255}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-[#0B1526]"
          />
        </div>
        <div>
          <label
            htmlFor="staff-phone"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {isAr ? "رقم الواتساب (بكود الدولة)" : "WhatsApp / Phone"}
          </label>
          <input
            id="staff-phone"
            name="phone"
            type="tel"
            maxLength={40}
            placeholder="2010xxxxxxxx"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-[#0B1526]"
          />
        </div>
        <div>
          <label
            htmlFor="staff-role"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {isAr ? "الدور الوظيفي" : "Role"}
          </label>
          <select
            id="staff-role"
            name="role"
            defaultValue="technician"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-[#0B1526]"
          >
            <option value="technician">{isAr ? "فني صيانة" : "Technician"}</option>
            <option value="service_manager">
              {isAr ? "مدير الخدمة" : "Service Manager"}
            </option>
            <option value="admin">{isAr ? "مدير النظام" : "Admin"}</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="staff-password"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {isAr
              ? "كلمة المرور المبدئية (12 حرفاً على الأقل)"
              : "Initial password (min 12 chars)"}
          </label>
          <input
            id="staff-password"
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={100}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-[#0B1526]"
          />
        </div>
      </div>

      {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
      {state.success && <p className="text-sm text-emerald-700">{state.success}</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-[#0B2545] px-4 py-2 text-sm font-medium text-white hover:bg-[#133560] disabled:opacity-50"
      >
        {pending
          ? isAr
            ? "جارٍ الإنشاء..."
            : "Creating…"
          : isAr
            ? "إنشاء مستخدم"
            : "Create staff user"}
      </button>
    </form>
  );
}

export function StaffRoleSelect({
  userId,
  currentRole,
}: {
  userId: string;
  currentRole: "admin" | "service_manager" | "technician";
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(updateStaffRole, INITIAL);

  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={currentRole}
        aria-label={isAr ? "دور الموظف" : "Staff role"}
        className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#0B1526]"
      >
        <option value="technician">{isAr ? "فني صيانة" : "Technician"}</option>
        <option value="service_manager">
          {isAr ? "مدير الخدمة" : "Service Manager"}
        </option>
        <option value="admin">{isAr ? "مدير النظام" : "Admin"}</option>
      </select>
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {pending ? "…" : isAr ? "حفظ" : "Save"}
      </button>
      {state.error && <span className="text-xs text-rose-600">{state.error}</span>}
    </form>
  );
}

export function StaffPhoneInput({
  userId,
  currentPhone,
}: {
  userId: string;
  currentPhone: string | null;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(updateStaffPhone, INITIAL);

  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="userId" value={userId} />
      <input
        name="phone"
        type="tel"
        defaultValue={currentPhone ?? ""}
        placeholder="2010xxxxxxxx"
        maxLength={40}
        aria-label={isAr ? "رقم الواتساب" : "WhatsApp phone"}
        className="w-32 rounded border border-slate-300 px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1526]"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {pending ? "…" : isAr ? "حفظ" : "Save"}
      </button>
      {state.error && <span className="text-xs text-rose-600">{state.error}</span>}
    </form>
  );
}

export function ToggleActiveButton({
  userId,
  active,
  disabled,
}: {
  userId: string;
  active: boolean;
  disabled?: boolean;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [state, action, pending] = useActionState(toggleStaffActive, INITIAL);

  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending || disabled}
        className={`rounded border px-2 py-1 text-xs disabled:opacity-50 ${
          active
            ? "border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/15"
            : "border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
        }`}
      >
        {pending
          ? "…"
          : active
            ? isAr
              ? "تعطيل"
              : "Deactivate"
            : isAr
              ? "إعادة تفعيل"
              : "Reactivate"}
      </button>
      {state.error && <span className="text-xs text-rose-600">{state.error}</span>}
    </form>
  );
}

export function ResetPasswordInline({ userId }: { userId: string }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(resetStaffPassword, INITIAL);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {isAr ? "إعادة تعيين كلمة المرور" : "Reset password"}
      </button>
    );
  }

  return (
    <form action={action} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="userId" value={userId} />
      <input
        name="password"
        type="password"
        required
        minLength={12}
        maxLength={100}
        placeholder={isAr ? "كلمة مرور جديدة (12+)" : "New password (12+)"}
        className="w-40 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#0B1526]"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-[#0B2545] px-2 py-1 text-xs text-white hover:bg-[#133560] disabled:opacity-50"
      >
        {pending ? "…" : isAr ? "تعيين" : "Set"}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
      >
        {isAr ? "إلغاء" : "Cancel"}
      </button>
      {state.error && <span className="text-xs text-rose-600">{state.error}</span>}
      {state.success && <span className="text-xs text-emerald-700">{state.success}</span>}
    </form>
  );
}
