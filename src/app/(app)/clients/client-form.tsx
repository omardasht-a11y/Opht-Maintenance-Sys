"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createClient, updateClient } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import type { Client } from "@/db/schema";
import { useLocale } from "@/lib/i18n/client";

const initialState: ActionState = {};

export function ClientForm({ client }: { client?: Client }) {
  const { tr } = useLocale();
  const [state, formAction, pending] = useActionState(
    client ? updateClient : createClient,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {client && <input type="hidden" name="id" value={client.id} />}

      <div>
        <label htmlFor="name" className={labelClass}>
          {tr("Client name *")}
        </label>
        <input
          id="name"
          name="name"
          required
          maxLength={200}
          defaultValue={client?.name}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="contactName" className={labelClass}>
          {tr("Contact person")}
        </label>
        <input
          id="contactName"
          name="contactName"
          maxLength={120}
          defaultValue={client?.contactName ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="email" className={labelClass}>
          {tr("Email")}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          maxLength={255}
          defaultValue={client?.email ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="phone" className={labelClass}>
          {tr("Phone")}
        </label>
        <input
          id="phone"
          name="phone"
          maxLength={40}
          defaultValue={client?.phone ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="address" className={labelClass}>
          {tr("Address")}
        </label>
        <textarea
          id="address"
          name="address"
          rows={2}
          maxLength={2000}
          defaultValue={client?.address ?? ""}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="notes" className={labelClass}>
          {tr("Notes")}
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          maxLength={4000}
          defaultValue={client?.notes ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? tr("Saving…") : client ? tr("Save changes") : tr("Create client")}
        </button>
        <Link href="/clients" className={buttonSecondaryClass}>
          {tr("Back to list")}
        </Link>
      </div>
    </form>
  );
}
