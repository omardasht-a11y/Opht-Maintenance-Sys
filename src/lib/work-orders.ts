import type { WorkOrderStatus, WorkOrderPriority } from "@/db/schema";

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: "Open",
  assigned: "Assigned",
  in_progress: "In progress",
  awaiting_parts: "Awaiting parts",
  resolved: "Resolved",
  closed: "Closed",
  invoiced: "Invoiced",
};

export const WORK_ORDER_PRIORITY_LABELS: Record<WorkOrderPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

/**
 * Allowed status transitions. The lifecycle from the system plan:
 * open → assigned → in progress → (awaiting parts ↔ in progress) → resolved
 * → closed → invoiced. Resolved work can be reopened to in progress.
 */
const TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  open: ["assigned", "in_progress"],
  assigned: ["in_progress", "open"],
  in_progress: ["awaiting_parts", "resolved"],
  awaiting_parts: ["in_progress", "resolved"],
  resolved: ["closed", "in_progress"],
  closed: ["invoiced"],
  invoiced: [],
};

export function canTransition(
  from: WorkOrderStatus,
  to: WorkOrderStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function nextStatuses(from: WorkOrderStatus): WorkOrderStatus[] {
  return TRANSITIONS[from];
}

export const FAILURE_CODE_LABELS: Record<string, { en: string; ar: string }> = {
  optical_alignment: { en: "Optical / laser alignment", ar: "خلل المحاذاة البصرية / الليزر" },
  power_supply: { en: "Power supply / electrical", ar: "مصدر الطاقة / كهرباء" },
  fluidics_phaco: { en: "Fluidics / aspiration / phaco", ar: "السوائل / الشفط / الفاكو" },
  laser_output: { en: "Laser output / energy drift", ar: "خرج الليزر / انحراف الطاقة" },
  software_pc: { en: "Software / PC / firmware", ar: "البرمجيات / الحاسب / النظام" },
  mechanical: { en: "Mechanical / actuator / pedal", ar: "عطل ميكانيكي / دواسة / حركة" },
  sensor_calibration: { en: "Sensor / calibration drift", ar: "حساس / انحراف المعايرة" },
  consumable_wear: { en: "Consumable / lamp / wear", ar: "مستهلكات / لمبة / تآكل" },
  user_error: { en: "Operator / setup error", ar: "خطأ تشغيل / إعداد" },
  preventive_routine: { en: "Routine preventive service", ar: "صيانة وقائية دورية" },
  other: { en: "Other", ar: "أخرى" },
};

export const ACTION_CODE_LABELS: Record<string, { en: string; ar: string }> = {
  repaired_onsite: { en: "Repaired on-site", ar: "إصلاح ميداني بالموقع" },
  part_replaced: { en: "Part / module replaced", ar: "استبدال قطعة / وحدة" },
  calibrated_aligned: { en: "Calibrated & aligned", ar: "معايرة وضبط" },
  software_updated: { en: "Software / firmware updated", ar: "تحديث البرمجيات" },
  cleaned_serviced: { en: "Cleaned & preventive service", ar: "تنظيف وصيانة وقائية" },
  referred_oem: { en: "Referred to OEM / workshop", ar: "تحويل للوكيل / الورشة" },
  no_fault_found: { en: "No fault found / verified OK", ar: "لا يوجد عطل / يعمل بكفاءة" },
  other: { en: "Other", ar: "أخرى" },
};

export const EST_RESULT_LABELS: Record<string, { en: string; ar: string }> = {
  pass: { en: "Pass (IEC 62353)", ar: "ناجح (IEC 62353)" },
  fail: { en: "Fail — Do not use", ar: "فاشل — يُمنع الاستخدام" },
  na: { en: "Not applicable", ar: "لا ينطبق" },
};
