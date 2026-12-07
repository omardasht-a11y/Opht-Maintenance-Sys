"use client";

import { useActionState, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Wrench,
} from "lucide-react";
import { issueInvoice } from "./actions";
import { useLocale } from "@/lib/i18n/client";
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

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

type CustomLine = { desc: string; qty: string; price: string };

const SERVICE_PRESETS: Array<{
  en: string;
  ar: string;
  defaultPrice: string;
}> = [
  {
    en: "Optical calibration & alignment",
    ar: "معايرة وضبط بصري للجهاز",
    defaultPrice: "250.00",
  },
  {
    en: "On-site preventive inspection",
    ar: "زيارة فحص وقائي ميدانية",
    defaultPrice: "150.00",
  },
  {
    en: "Emergency dispatch & travel fee",
    ar: "رسوم استجابة طارئة وانتقال",
    defaultPrice: "120.00",
  },
  {
    en: "Loaner unit / consumables",
    ar: "جهاز بديل مؤقت / مستهلكات",
    defaultPrice: "95.00",
  },
];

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
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const cur = isAr ? "دولار" : "USD";

  const [state, formAction, pending] = useActionState(
    issueInvoice,
    initialState,
  );

  const [woState, setWoState] = useState<
    Record<string, { selected: boolean; hours: string; rate: string }>
  >(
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
  const [dueDate, setDueDate] = useState<string>(addDaysIso(30));

  const selectedWoCount = useMemo(
    () => workOrders.filter((w) => woState[w.id]?.selected).length,
    [workOrders, woState],
  );
  const selectedFeeCount = useMemo(
    () =>
      contractFees.filter(
        (f) => feeState[`${f.contractId}:${f.deviceId}:${f.periodStart}`],
      ).length,
    [contractFees, feeState],
  );

  const totals = useMemo(() => {
    let woSubtotal = 0;
    let feeSubtotal = 0;
    let customSubtotal = 0;

    for (const w of workOrders) {
      const s = woState[w.id];
      if (!s?.selected) continue;
      woSubtotal += (Number(s.hours) || 0) * (Number(s.rate) || 0) + w.partsUsd;
    }
    for (const f of contractFees) {
      const key = `${f.contractId}:${f.deviceId}:${f.periodStart}`;
      if (feeState[key]) feeSubtotal += Number(f.periodicFeeUsd);
    }
    for (const c of customLines) {
      customSubtotal += (Number(c.qty) || 0) * (Number(c.price) || 0);
    }
    const subtotal = round2(woSubtotal + feeSubtotal + customSubtotal);
    const tax = round2((subtotal * taxRatePercent) / 100);
    return {
      woSubtotal: round2(woSubtotal),
      feeSubtotal: round2(feeSubtotal),
      customSubtotal: round2(customSubtotal),
      subtotal,
      tax,
      total: round2(subtotal + tax),
    };
  }, [workOrders, contractFees, woState, feeState, customLines, taxRatePercent]);

  const nothingSelected =
    totals.subtotal === 0 &&
    totals.tax === 0 &&
    customLines.every((c) => !c.desc.trim());

  const toggleAllWos = (checked: boolean) => {
    setWoState((prev) => {
      const next = { ...prev };
      for (const w of workOrders) {
        next[w.id] = { ...next[w.id], selected: checked };
      }
      return next;
    });
  };

  const toggleAllFees = (checked: boolean) => {
    setFeeState(
      Object.fromEntries(
        contractFees.map(
          (f) =>
            [`${f.contractId}:${f.deviceId}:${f.periodStart}`, checked] as const,
        ),
      ),
    );
  };

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="clientId" value={clientId} />

      {/* Guidance banner */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-[#0B1526] dark:text-slate-300">
        <p className="font-medium text-slate-900 dark:text-slate-100">
          {isAr
            ? `إعداد فاتورة للعميل: ${clientName}`
            : `Preparing invoice for ${clientName}`}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {isAr
            ? "راجع البنود القابلة للفوترة أدناه، عدّل ساعات العمل أو الأجور أو أضف بنوداً مخصصة، ثم اضغط إصدار الفاتورة. يتم ترقيم الفاتورة وتأريخها تلقائياً وتُغلق أوامر العمل المدرجة لمنع تكرار الفوترة."
            : "Review the billable items below, adjust labor hours and rates or add custom service lines, then issue. The invoice is numbered and dated automatically, and included work orders are locked against double-billing."}
        </p>
      </div>

      {/* 1. Billable Work Orders */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAr
                ? `أوامر العمل المكتملة (${selectedWoCount} / ${workOrders.length})`
                : `Billable work orders (${selectedWoCount} / ${workOrders.length})`}
            </h2>
          </div>
          {workOrders.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => toggleAllWos(true)}
                className="font-medium text-[#0F766E] hover:underline"
              >
                {isAr ? "تحديد الكل" : "Select all"}
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={() => toggleAllWos(false)}
                className="font-medium text-slate-500 hover:underline dark:text-slate-400"
              >
                {isAr ? "إلغاء التحديد" : "Clear"}
              </button>
            </div>
          )}
        </div>

        {workOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {isAr
              ? "لا توجد أوامر عمل مكتملة أو مغلقة بانتظار الفوترة لهذا العميل حالياً."
              : "No resolved or closed work orders are waiting to be billed for this client."}
          </div>
        ) : (
          <div className="space-y-2.5">
            {workOrders.map((w) => {
              const s = woState[w.id];
              const labor = (Number(s.hours) || 0) * (Number(s.rate) || 0);
              const lineTotal = labor + w.partsUsd;
              return (
                <div
                  key={w.id}
                  className={`rounded-xl border p-4 transition ${
                    s.selected
                      ? "border-teal-500/40 bg-white shadow-xs dark:border-teal-500/30 dark:bg-[#0D1A2D]"
                      : "border-slate-200 bg-slate-50/50 opacity-70 dark:border-slate-800 dark:bg-[#0B1526]/60"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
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
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                      />
                      <span>
                        <span className="font-mono text-xs font-semibold text-[#0F766E]">
                          {w.number}
                        </span>{" "}
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {w.deviceLabel}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                          {w.faultReport}
                        </span>
                      </span>
                    </label>
                    {s.selected && (
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {fmt(lineTotal)} {cur}
                      </span>
                    )}
                  </div>

                  {s.selected && (
                    <div className="mt-3 flex flex-wrap items-end gap-3 ps-6">
                      <div className="w-28">
                        <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                          {isAr ? "الساعات" : "Hours"}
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
                      <div className="w-36">
                        <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                          {isAr ? "الأجر (دولار/ساعة)" : "Rate (USD/h)"}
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
                      <div className="flex flex-wrap items-center gap-3 pb-2 text-xs text-slate-600 dark:text-slate-300">
                        <span>
                          {isAr ? "العمل الهندسي:" : "Labor:"}{" "}
                          <strong className="font-mono">
                            {fmt(labor)} {cur}
                          </strong>
                        </span>
                        <span>
                          {isAr ? "قطع الغيار:" : "Parts:"}{" "}
                          <strong className="font-mono">
                            {fmt(w.partsUsd)} {cur}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Contract Fee Periods */}
      <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAr
                ? `فترات رسوم العقود المستحقة (${selectedFeeCount} / ${contractFees.length})`
                : `Contract fee periods (${selectedFeeCount} / ${contractFees.length})`}
            </h2>
          </div>
          {contractFees.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => toggleAllFees(true)}
                className="font-medium text-[#0F766E] hover:underline"
              >
                {isAr ? "تحديد الكل" : "Select all"}
              </button>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={() => toggleAllFees(false)}
                className="font-medium text-slate-500 hover:underline dark:text-slate-400"
              >
                {isAr ? "إلغاء التحديد" : "Clear"}
              </button>
            </div>
          )}
        </div>

        {contractFees.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {isAr
              ? "لا توجد فترات عقود صيانة مستحقة وغير مفوترة لهذا العميل حالياً."
              : "No fully elapsed contract periods are unbilled for this client."}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D1A2D]">
            <table className="min-w-full text-sm">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {contractFees.map((f) => {
                  const key = `${f.contractId}:${f.deviceId}:${f.periodStart}`;
                  return (
                    <tr key={key}>
                      <td className="px-4 py-3">
                        <label className="flex cursor-pointer flex-wrap items-center gap-2">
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
                            className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                          />
                          <span className="font-mono text-xs font-semibold text-[#0F766E]">
                            {f.contractNumber}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {f.contractTitle}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            · {f.deviceLabel}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {f.periodStart} → {f.periodEnd}
                          </span>
                        </label>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-end font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {fmt(Number(f.periodicFeeUsd))} {cur}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Manual / Custom Lines + Quick Presets */}
      <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#0F766E]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAr
                ? `بنود مخصصة (${customLines.length})`
                : `Manual / custom lines (${customLines.length})`}
            </h2>
          </div>
          <button
            type="button"
            className={`${buttonSecondaryClass} inline-flex items-center gap-1.5`}
            onClick={() =>
              setCustomLines((prev) => [
                ...prev,
                { desc: "", qty: "1", price: "" },
              ])
            }
          >
            <Plus className="h-4 w-4" />
            {isAr ? "إضافة بند" : "Add line"}
          </button>
        </div>

        {/* Quick service presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-[#0F766E]" />
            {isAr ? "إضافة سريعة:" : "Quick add:"}
          </span>
          {SERVICE_PRESETS.map((preset) => (
            <button
              key={preset.en}
              type="button"
              onClick={() =>
                setCustomLines((prev) => [
                  ...prev,
                  {
                    desc: isAr ? preset.ar : preset.en,
                    qty: "1",
                    price: preset.defaultPrice,
                  },
                ])
              }
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-500 hover:text-[#0F766E] dark:border-slate-700 dark:bg-[#0D1A2D] dark:text-slate-300 dark:hover:border-teal-500 dark:hover:text-teal-300"
            >
              + {isAr ? preset.ar : preset.en}
            </button>
          ))}
        </div>

        {customLines.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? "اختياري: أضف رسوم الانتقال أو خدمات المعايرة أو أي خدمات إضافية خارج أوامر العمل والعقود."
              : "Optional: travel, calibration services, or anything else billed outside work orders and contracts."}
          </p>
        ) : (
          <div className="space-y-2.5">
            {customLines.map((line, i) => {
              const rowTotal =
                (Number(line.qty) || 0) * (Number(line.price) || 0);
              return (
                <div
                  key={i}
                  className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#0D1A2D]"
                >
                  <div className="min-w-60 grow">
                    <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                      {isAr ? "الوصف" : "Description"}
                    </label>
                    <input
                      name="customDesc"
                      value={line.desc}
                      placeholder={
                        isAr
                          ? "مثال: معايرة جهاز فاكو أو زيارة فحص..."
                          : "e.g. Optical calibration or on-site visit..."
                      }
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
                    <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                      {isAr ? "الكمية" : "Qty"}
                    </label>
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
                  <div className="w-36">
                    <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                      {isAr ? "سعر الوحدة (دولار)" : "Unit price (USD)"}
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
                  <div className="flex items-center gap-3 pb-2">
                    <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {fmt(rowTotal)} {cur}
                    </span>
                    <button
                      type="button"
                      title={isAr ? "حذف البند" : "Remove line"}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      onClick={() =>
                        setCustomLines((prev) =>
                          prev.filter((_, j) => j !== i),
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Payment Terms, Due Date, Notes & Live Summary */}
      <div className="grid gap-5 border-t border-slate-200 pt-5 dark:border-slate-800 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="dueDate" className={labelClass}>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-[#0F766E]" />
                  {isAr ? "تاريخ الاستحقاق (اختياري)" : "Due date (optional)"}
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { days: 0, en: "Today", ar: "فوري" },
                  { days: 15, en: "Net 15", ar: "15 يوم" },
                  { days: 30, en: "Net 30", ar: "30 يوم" },
                  { days: 60, en: "Net 60", ar: "60 يوم" },
                ].map((term) => (
                  <button
                    key={term.days}
                    type="button"
                    onClick={() => setDueDate(addDaysIso(term.days))}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-500 hover:text-[#0F766E] dark:border-slate-700 dark:bg-[#0D1A2D] dark:text-slate-300"
                  >
                    {isAr ? term.ar : term.en}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="dueDate"
              name="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={`mt-1.5 max-w-xs ${inputClass}`}
            />
          </div>

          <div>
            <label htmlFor="notes" className={labelClass}>
              {isAr ? "ملاحظات الفاتورة (اختياري)" : "Invoice notes (optional)"}
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              maxLength={2000}
              placeholder={
                isAr
                  ? "مثال: تعليمات التحويل البنكي أو رقم أمر الشراء أو شروط السداد..."
                  : "e.g. Bank transfer details, PO reference, or payment instructions..."
              }
              className={`mt-1.5 ${inputClass}`}
            />
          </div>
        </div>

        {/* Summary card */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-[#0B1526] lg:col-span-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isAr ? "ملخص الفاتورة" : "Invoice summary"}
          </h3>

          <dl className="mt-3 space-y-2 text-sm">
            {totals.woSubtotal > 0 && (
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <dt>{isAr ? "أوامر العمل" : "Work orders"}</dt>
                <dd className="font-mono">
                  {fmt(totals.woSubtotal)} {cur}
                </dd>
              </div>
            )}
            {totals.feeSubtotal > 0 && (
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <dt>{isAr ? "رسوم العقود" : "Contract fees"}</dt>
                <dd className="font-mono">
                  {fmt(totals.feeSubtotal)} {cur}
                </dd>
              </div>
            )}
            {totals.customSubtotal > 0 && (
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <dt>{isAr ? "البنود المخصصة" : "Custom lines"}</dt>
                <dd className="font-mono">
                  {fmt(totals.customSubtotal)} {cur}
                </dd>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-slate-700 dark:border-slate-800 dark:text-slate-200">
              <dt>{isAr ? "المجموع الفرعي" : "Subtotal"}</dt>
              <dd className="font-mono font-medium">
                {fmt(totals.subtotal)} {cur}
              </dd>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <dt>
                {isAr
                  ? `ضريبة القيمة المضافة (${taxRatePercent.toFixed(2)}%)`
                  : `VAT (${taxRatePercent.toFixed(2)}%)`}
              </dt>
              <dd className="font-mono">
                {fmt(totals.tax)} {cur}
              </dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900 dark:border-slate-800 dark:text-white">
              <dt>{isAr ? "الإجمالي المستحق" : "Total due"}</dt>
              <dd className="font-mono text-[#0F766E] dark:text-teal-400">
                {fmt(totals.total)} {cur}
              </dd>
            </div>
          </dl>

          <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {isAr
              ? "يتم تثبيت نسبة الضريبة من إعدادات النظام لحظة الإصدار؛ التعديلات اللاحقة لا تغير الفواتير الصادرة."
              : "The VAT rate is snapshotted from Settings when issued; later changes never rewrite issued invoices."}
          </p>

          {state.error && (
            <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || nothingSelected}
            className={`mt-4 inline-flex w-full items-center justify-center gap-2 ${buttonClass}`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {pending
              ? isAr
                ? "جارٍ إصدار الفاتورة..."
                : "Issuing invoice..."
              : isAr
                ? "إصدار الفاتورة"
                : "Issue invoice"}
          </button>
        </div>
      </div>
    </form>
  );
}
