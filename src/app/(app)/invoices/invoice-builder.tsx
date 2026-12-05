"use client";

import { useActionState, useMemo, useState } from "react";
import { issueInvoice } from "./actions";
import {
  inputClass,
  labelClass,
  buttonClass,
  buttonSecondaryClass,
  type ActionState,
} from "@/lib/form-state";

type BillableWorkOrder = {
  id: string;
  number: string;
  deviceLabel: string;
  faultReport: string;
  laborMinutes: number;
  laborHours: number;
  partsUsd: number;
  contractLaborRateUsd: string | null;
};

type DueContractFee = {
  contractId: string;
  contractNumber: string;
  contractTitle: string;
  deviceId: string;
  deviceLabel: string;
  periodicFeeUsd: string;
  periodStart: string;
  periodEnd: string;
};

const initialState: ActionState = {};

const round2 = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) => round2(n).toFixed(2);

type CustomLine = { desc: string; qty: string; price: string };

export function InvoiceBuilder({
  clientId,
  clientName,
  taxRatePercent,
  defaultLaborRateUsd,
  workOrders,
  contractFees,
}: {
  clientId: string;
  clientName: string;
  taxRatePercent: number;
  defaultLaborRateUsd: string | null;
  workOrders: BillableWorkOrder[];
  contractFees: DueContractFee[];
}) {
  const [state, formAction, pending] = useActionState(
    issueInvoice,
    initialState,
  );

  const [woState, setWoState] = useState<Record<string, { selected: boolean; hours: string; rate: string }>>(
    Object.fromEntries(
      workOrders.map((w) => [
        w.id,
        {
          selected: true,
          hours: String(w.laborHours),
          rate: String(w.contractLaborRateUsd ?? defaultLaborRateUsd ?? "0"),
        },
      ]),
    ),
  );
  const [feeState, setFeeState] = useState<Record<string, boolean>>(
    Object.fromEntries(
      contractFees.map(
        (f) => [`${f.contractId}:${f.deviceId}:${f.periodStart}`, true] as const,
      ),
    ),
  );
  const [customLines, setCustomLines] = useState<CustomLine[]>([]);

  const totals = useMemo(() => {
    let subtotal = 0;
    for (const w of workOrders) {
      const s = woState[w.id];
      if (!s?.selected) continue;
      subtotal += (Number(s.hours) || 0) * (Number(s.rate) || 0) + w.partsUsd;
    }
    for (const f of contractFees) {
      const key = `${f.contractId}:${f.deviceId}:${f.periodStart}`;
      if (feeState[key]) subtotal += Number(f.periodicFeeUsd);
    }
    for (const c of customLines) {
      subtotal += (Number(c.qty) || 0) * (Number(c.price) || 0);
    }
    subtotal = round2(subtotal);
    const tax = round2((subtotal * taxRatePercent) / 100);
    return { subtotal, tax, total: round2(subtotal + tax) };
  }, [workOrders, contractFees, woState, feeState, customLines, taxRatePercent]);

  const nothingSelected =
    totals.subtotal === 0 && totals.tax === 0 && customLines.every((c) => !c.desc.trim());

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="clientId" value={clientId} />

      <div>
        <h1 className="text-lg font-semibold text-gray-900">
          New invoice — {clientName}
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Review the billable items below, adjust hours and rates as needed,
          then issue. The invoice is numbered and dated when issued, and its
          work orders become non-billable.
        </p>
      </div>

      <section>
        <h2 className="text-sm font-semibold text-gray-900">
          Work orders ({workOrders.length})
        </h2>
        {workOrders.length === 0 && (
          <p className="mt-2 text-sm text-gray-500">
            No resolved or closed work orders are waiting to be billed for this
            client.
          </p>
        )}
        <div className="mt-2 space-y-2">
          {workOrders.map((w) => {
            const s = woState[w.id];
            const labor = (Number(s.hours) || 0) * (Number(s.rate) || 0);
            return (
              <div
                key={w.id}
                className="rounded-lg border border-gray-200 bg-white p-3"
              >
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    name={`wo_${w.id}`}
                    value="on"
                    checked={s.selected}
                    onChange={(e) =>
                      setWoState((prev) => ({
                        ...prev,
                        [w.id]: { ...prev[w.id], selected: e.target.checked },
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-gray-300"
                  />
                  <span>
                    <span className="font-medium text-gray-900">
                      {w.number}
                    </span>{" "}
                    <span className="text-gray-600">{w.deviceLabel}</span>
                    <span className="block text-xs text-gray-500">
                      {w.faultReport}
                    </span>
                  </span>
                </label>
                {s.selected && (
                  <div className="mt-2 flex flex-wrap items-end gap-3 pl-6">
                    <div className="w-28">
                      <label className="block text-xs text-gray-500">
                        Hours
                      </label>
                      <input
                        name={`hours_${w.id}`}
                        type="number"
                        step="0.25"
                        min={0}
                        value={s.hours}
                        onChange={(e) =>
                          setWoState((prev) => ({
                            ...prev,
                            [w.id]: { ...prev[w.id], hours: e.target.value },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="w-32">
                      <label className="block text-xs text-gray-500">
                        Rate (USD/h)
                      </label>
                      <input
                        name={`rate_${w.id}`}
                        type="number"
                        step="0.01"
                        min={0}
                        value={s.rate}
                        onChange={(e) =>
                          setWoState((prev) => ({
                            ...prev,
                            [w.id]: { ...prev[w.id], rate: e.target.value },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <span className="text-sm text-gray-600">
                      Labor {fmt(labor)} USD
                    </span>
                    <span className="text-sm text-gray-600">
                      Parts {fmt(w.partsUsd)} USD
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-gray-900">
          Contract fee periods ({contractFees.length})
        </h2>
        {contractFees.length === 0 && (
          <p className="mt-2 text-sm text-gray-500">
            No fully elapsed contract periods are unbilled for this client.
          </p>
        )}
        <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <tbody>
              {contractFees.map((f) => {
                const key = `${f.contractId}:${f.deviceId}:${f.periodStart}`;
                return (
                  <tr key={key} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          name={`fee_${key}`}
                          value="on"
                          checked={feeState[key] ?? false}
                          onChange={(e) =>
                            setFeeState((prev) => ({
                              ...prev,
                              [key]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-gray-300"
                        />
                        <span className="text-gray-900">
                          {f.contractNumber} {f.contractTitle}
                        </span>
                        <span className="text-gray-600">{f.deviceLabel}</span>
                        <span className="text-gray-500">
                          {f.periodStart} → {f.periodEnd}
                        </span>
                      </label>
                    </td>
                    <td className="px-4 py-3 text-right text-gray-900">
                      {fmt(Number(f.periodicFeeUsd))} USD
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">
            Manual lines ({customLines.length})
          </h2>
          <button
            type="button"
            className={buttonSecondaryClass}
            onClick={() =>
              setCustomLines((prev) => [...prev, { desc: "", qty: "1", price: "" }])
            }
          >
            Add line
          </button>
        </div>
        {customLines.length === 0 && (
          <p className="mt-2 text-sm text-gray-500">
            Optional: travel, calibration services, or anything else billed
            outside work orders and contracts.
          </p>
        )}
        <div className="mt-2 space-y-2">
          {customLines.map((line, i) => (
            <div key={i} className="flex flex-wrap items-end gap-3">
              <div className="min-w-64 grow">
                <label className="block text-xs text-gray-500">
                  Description
                </label>
                <input
                  name="customDesc"
                  value={line.desc}
                  onChange={(e) =>
                    setCustomLines((prev) =>
                      prev.map((l, j) =>
                        j === i ? { ...l, desc: e.target.value } : l,
                      ),
                    )
                  }
                  maxLength={500}
                  className={inputClass}
                />
              </div>
              <div className="w-24">
                <label className="block text-xs text-gray-500">Qty</label>
                <input
                  name="customQty"
                  type="number"
                  step="0.01"
                  min={0}
                  value={line.qty}
                  onChange={(e) =>
                    setCustomLines((prev) =>
                      prev.map((l, j) =>
                        j === i ? { ...l, qty: e.target.value } : l,
                      ),
                    )
                  }
                  className={inputClass}
                />
              </div>
              <div className="w-32">
                <label className="block text-xs text-gray-500">
                  Unit price (USD)
                </label>
                <input
                  name="customPrice"
                  type="number"
                  step="0.01"
                  min={0}
                  value={line.price}
                  onChange={(e) =>
                    setCustomLines((prev) =>
                      prev.map((l, j) =>
                        j === i ? { ...l, price: e.target.value } : l,
                      ),
                    )
                  }
                  className={inputClass}
                />
              </div>
              <button
                type="button"
                className="pb-2 text-sm text-red-600 underline hover:text-red-700"
                onClick={() =>
                  setCustomLines((prev) => prev.filter((_, j) => j !== i))
                }
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-md rounded-lg border border-gray-200 bg-white p-4">
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Subtotal</span>
          <span className="text-gray-900">{fmt(totals.subtotal)} USD</span>
        </div>
        <div className="mt-1 flex justify-between text-sm">
          <span className="text-gray-600">VAT ({taxRatePercent.toFixed(2)}%)</span>
          <span className="text-gray-900">{fmt(totals.tax)} USD</span>
        </div>
        <div className="mt-2 flex justify-between border-t border-gray-200 pt-2 text-sm font-semibold">
          <span className="text-gray-900">Total</span>
          <span className="text-gray-900">{fmt(totals.total)} USD</span>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          The VAT rate is snapshotted from Settings when the invoice is issued;
          later changes never rewrite issued invoices.
        </p>
      </section>

      <section className="flex flex-wrap items-end gap-4">
        <div className="w-48">
          <label htmlFor="dueDate" className={labelClass}>
            Due date (optional)
          </label>
          <input
            id="dueDate"
            name="dueDate"
            type="date"
            className={inputClass}
          />
        </div>
        <div className="min-w-64 grow">
          <label htmlFor="notes" className={labelClass}>
            Notes (optional)
          </label>
          <input id="notes" name="notes" maxLength={2000} className={inputClass} />
        </div>
      </section>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <button type="submit" disabled={pending || nothingSelected} className={buttonClass}>
        {pending ? "Issuing…" : "Issue invoice"}
      </button>
    </form>
  );
}
