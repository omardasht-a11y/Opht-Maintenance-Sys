"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerPortalUser } from "./actions";
import type { ActionState } from "@/lib/form-state";

export function RegisterForm({ invite }: { invite: string }) {
  const [state, action, pending] = useActionState(
    async (_prev: ActionState, formData: FormData) => {
      formData.set("invite", invite);
      return registerPortalUser(_prev, formData);
    },
    {} as ActionState,
  );

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-gray-900">
          Create your portal account
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Client portal for Opht Maintenance Pro. Submit maintenance tickets and
          follow your service history.
        </p>

        <form action={action} className="mt-6 space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700">
              Full name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              maxLength={120}
              autoComplete="name"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Work email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
            />
            <p className="mt-1 text-xs text-gray-500">At least 8 characters.</p>
          </div>

          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          {state.success && (
            <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
              {state.success}{" "}
              <Link href="/login" className="underline">
                Sign in
              </Link>
            </div>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {pending ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-gray-500">
          Already have an account?{" "}
          <Link href="/login" className="underline hover:text-gray-700">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
