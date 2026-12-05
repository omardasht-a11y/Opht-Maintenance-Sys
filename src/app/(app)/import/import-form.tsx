"use client";

import { useActionState, useState } from "react";
import { importCsv } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  type ActionState,
} from "@/lib/form-state";
import { IMPORT_LABELS, IMPORT_TEMPLATES, type ImportEntity } from "@/lib/import-templates";

const initialState: ActionState = {};

export function ImportForm() {
  const [state, formAction, pending] = useActionState(importCsv, initialState);
  const [entity, setEntity] = useState<ImportEntity>("clients");

  return (
    <form action={formAction} className="max-w-xl space-y-4">
      <div>
        <label htmlFor="entity" className={labelClass}>
          Import type *
        </label>
        <select
          id="entity"
          name="entity"
          value={entity}
          onChange={(e) => setEntity(e.target.value as ImportEntity)}
          className={inputClass}
        >
          {Object.entries(IMPORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">
        <p className="font-medium text-gray-700">Required CSV header</p>
        <code className="mt-1 block break-all text-xs text-gray-800">
          {IMPORT_TEMPLATES[entity]}
        </code>
        <p className="mt-2 text-xs">
          For devices, missing clients, sites and device models are created
          automatically from the row values. Dates use YYYY-MM-DD.
        </p>
      </div>

      <div>
        <label htmlFor="file" className={labelClass}>
          CSV file *
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className={inputClass}
        />
      </div>

      {state.error && (
        <p className="break-words text-sm text-red-600">{state.error}</p>
      )}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Importing…" : "Import"}
      </button>
    </form>
  );
}
