"use client";

import { useActionState } from "react";
import Link from "next/link";
import { createSite, updateSite } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import type { Site } from "@/db/schema";
import { useLocale } from "@/lib/i18n/client";

type ClientOption = { id: string; name: string };
const initialState: ActionState = {};

export function SiteForm({
  site,
  clientOptions,
  lockedClientId,
}: {
  site?: Site;
  clientOptions: ClientOption[];
  lockedClientId?: string;
}) {
  const { tr } = useLocale();
  const [state, formAction, pending] = useActionState(
    site ? updateSite : createSite,
    initialState,
  );

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      {site && <input type="hidden" name="id" value={site.id} />}

      <div>
        <label htmlFor="clientId" className={labelClass}>
          {tr("Client *")}
        </label>
        {lockedClientId ? (
          <input type="hidden" name="clientId" value={lockedClientId} />
        ) : (
          <select
            id="clientId"
            name="clientId"
            required
            defaultValue={site?.clientId ?? ""}
            className={inputClass}
          >
            <option value="" disabled>
              {tr("Select a client…")}
            </option>
            {clientOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div>
        <label htmlFor="name" className={labelClass}>
          {tr("Site name *")}
        </label>
        <input
          id="name"
          name="name"
          required
          maxLength={200}
          defaultValue={site?.name}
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
          defaultValue={site?.address ?? ""}
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="city" className={labelClass}>
            {tr("City")}
          </label>
          <input
            id="city"
            name="city"
            maxLength={120}
            defaultValue={site?.city ?? ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="country" className={labelClass}>
            {tr("Country")}
          </label>
          <input
            id="country"
            name="country"
            maxLength={120}
            defaultValue={site?.country ?? ""}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label htmlFor="phone" className={labelClass}>
          {tr("Phone")}
        </label>
        <input
          id="phone"
          name="phone"
          maxLength={40}
          defaultValue={site?.phone ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? tr("Saving…") : site ? tr("Save changes") : tr("Create site")}
        </button>
        <Link href="/sites" className={buttonSecondaryClass}>
          {tr("Back to list")}
        </Link>
      </div>
    </form>
  );
}
