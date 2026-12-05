"use client";

import { useActionState, useState } from "react";
import {
  createPmTemplate,
  updatePmTemplate,
} from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";
import { DEVICE_CATEGORY_LABELS } from "@/lib/labels";
import type { DeviceCategory } from "@/db/schema";

type Item = { itemText: string; required: boolean };

const initialState: ActionState = {};

export function PmTemplateForm({
  template,
  initialItems,
}: {
  template?: {
    id: string;
    name: string;
    deviceCategory: DeviceCategory;
    description: string | null;
    version: number;
  };
  initialItems?: Item[];
}) {
  const [state, formAction, pending] = useActionState(
    template ? updatePmTemplate : createPmTemplate,
    initialState,
  );
  const [items, setItems] = useState<Item[]>(
    initialItems && initialItems.length > 0
      ? initialItems
      : [{ itemText: "", required: true }],
  );

  function updateItem(index: number, patch: Partial<Item>) {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function moveItem(index: number, direction: -1 | 1) {
    setItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  return (
    <form action={formAction} className="max-w-2xl space-y-4">
      {template && <input type="hidden" name="id" value={template.id} />}
      <input type="hidden" name="items" value={JSON.stringify(items)} />

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="name" className={labelClass}>
            Template name
          </label>
          <input
            id="name"
            name="name"
            maxLength={200}
            defaultValue={template?.name ?? ""}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label htmlFor="deviceCategory" className={labelClass}>
            Device category
          </label>
          <select
            id="deviceCategory"
            name="deviceCategory"
            defaultValue={template?.deviceCategory ?? "other"}
            className={inputClass}
          >
            {Object.entries(DEVICE_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="description" className={labelClass}>
          Description (optional)
        </label>
        <textarea
          id="description"
          name="description"
          rows={2}
          maxLength={2000}
          defaultValue={template?.description ?? ""}
          className={inputClass}
        />
      </div>

      <div>
        <span className={labelClass}>Checklist items</span>
        <div className="mt-1 space-y-2">
          {items.map((item, index) => (
            <div key={index} className="flex items-start gap-2">
              <span className="pt-2 text-xs text-gray-400">{index + 1}.</span>
              <input
                value={item.itemText}
                onChange={(e) => updateItem(index, { itemText: e.target.value })}
                maxLength={500}
                placeholder="e.g. Check irrigation fluid flow and aspiration"
                className={inputClass}
              />
              <label className="flex shrink-0 items-center gap-1 pt-2 text-xs text-gray-600">
                <input
                  type="checkbox"
                  checked={item.required}
                  onChange={(e) =>
                    updateItem(index, { required: e.target.checked })
                  }
                />
                Required
              </label>
              <button
                type="button"
                onClick={() => moveItem(index, -1)}
                disabled={index === 0}
                className="pt-1 text-xs text-gray-400 hover:text-gray-600 disabled:opacity-30"
                aria-label="Move up"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => moveItem(index, 1)}
                disabled={index === items.length - 1}
                className="pt-1 text-xs text-gray-400 hover:text-gray-600 disabled:opacity-30"
                aria-label="Move down"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => removeItem(index)}
                disabled={items.length === 1}
                className="pt-1 text-xs text-red-500 hover:text-red-700 disabled:opacity-30"
                aria-label="Remove item"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setItems((prev) => [...prev, { itemText: "", required: true }])}
          className={buttonSecondaryClass + " mt-2"}
        >
          Add item
        </button>
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-700">{state.success}</p>
      )}

      <button type="submit" disabled={pending} className={buttonClass}>
        {pending
          ? "Saving…"
          : template
            ? "Save (bumps version)"
            : "Create template"}
      </button>
      {template && (
        <p className="text-xs text-gray-500">
          Current version: {template.version}. Saving creates version{" "}
          {template.version + 1}; completed checklists keep the version they
          were executed against.
        </p>
      )}
    </form>
  );
}
