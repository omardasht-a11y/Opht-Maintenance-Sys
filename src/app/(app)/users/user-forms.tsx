"use client";

import { useActionState, useState } from "react";
import {
  createStaffUser,
  resetStaffPassword,
  toggleStaffActive,
  updateStaffRole,
} from "./actions";
import type { ActionState } from "@/lib/form-state";

const INITIAL: ActionState = {};

export function CreateStaffUserForm() {
  const [state, action, pending] = useActionState(createStaffUser, INITIAL);

  return (
    <form
      action={action}
      className="rounded-lg border border-gray-200 bg-white p-4 space-y-4"
    >
      <h2 className="text-sm font-medium text-gray-900">Add staff user</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="staff-name"
            className="block text-xs font-medium text-gray-700"
          >
            Full name
          </label>
          <input
            id="staff-name"
            name="name"
            required
            maxLength={120}
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="staff-email"
            className="block text-xs font-medium text-gray-700"
          >
            Email
          </label>
          <input
            id="staff-email"
            name="email"
            type="email"
            required
            maxLength={255}
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="staff-role"
            className="block text-xs font-medium text-gray-700"
          >
            Role
          </label>
          <select
            id="staff-role"
            name="role"
            defaultValue="technician"
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          >
            <option value="technician">Technician</option>
            <option value="service_manager">Service Manager</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="staff-password"
            className="block text-xs font-medium text-gray-700"
          >
            Initial password (min 12 chars)
          </label>
          <input
            id="staff-password"
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={100}
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && <p className="text-sm text-green-700">{state.success}</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-gray-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create staff user"}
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
  const [state, action, pending] = useActionState(updateStaffRole, INITIAL);

  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={currentRole}
        aria-label="Staff role"
        className="rounded border border-gray-300 px-2 py-1 text-xs"
      >
        <option value="technician">Technician</option>
        <option value="service_manager">Service Manager</option>
        <option value="admin">Admin</option>
      </select>
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        {pending ? "…" : "Save"}
      </button>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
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
            ? "border-red-200 text-red-700 hover:bg-red-50"
            : "border-green-200 text-green-700 hover:bg-green-50"
        }`}
      >
        {pending ? "…" : active ? "Deactivate" : "Reactivate"}
      </button>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

export function ResetPasswordInline({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(resetStaffPassword, INITIAL);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
      >
        Reset password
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
        placeholder="New password (12+)"
        className="w-40 rounded border border-gray-300 px-2 py-1 text-xs"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-gray-900 px-2 py-1 text-xs text-white hover:bg-gray-800 disabled:opacity-50"
      >
        {pending ? "…" : "Set"}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-xs text-gray-500 hover:text-gray-800"
      >
        Cancel
      </button>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
      {state.success && <span className="text-xs text-green-700">{state.success}</span>}
    </form>
  );
}
