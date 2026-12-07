import { TranslatedText } from "@/components/ui/translated-text";

export type BadgeTone =
  | "neutral"
  | "info"
  | "teal"
  | "success"
  | "warning"
  | "danger";

const TONE_CLASSES: Record<BadgeTone, { wrap: string; dot: string }> = {
  neutral: {
    wrap: "bg-slate-100 text-slate-700 ring-slate-200/80",
    dot: "bg-slate-400",
  },
  info: {
    wrap: "bg-sky-50 text-sky-800 ring-sky-200/80",
    dot: "bg-sky-500",
  },
  teal: {
    wrap: "bg-teal-50 text-teal-800 ring-teal-200/80",
    dot: "bg-teal-600",
  },
  success: {
    wrap: "bg-emerald-50 text-emerald-800 ring-emerald-200/80",
    dot: "bg-emerald-500",
  },
  warning: {
    wrap: "bg-amber-50 text-amber-800 ring-amber-200/80",
    dot: "bg-amber-500",
  },
  danger: {
    wrap: "bg-rose-50 text-rose-800 ring-rose-200/80",
    dot: "bg-rose-600",
  },
};

export function StatusBadge({
  label,
  tone = "neutral",
  dot = true,
  className = "",
}: {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}) {
  const styles = TONE_CLASSES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${styles.wrap} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`} />}
      <TranslatedText text={label} />
    </span>
  );
}

export function statusTone(value: string): BadgeTone {
  switch (value) {
    case "in_service":
    case "pass":
    case "paid":
    case "active":
    case "completed":
    case "resolved":
    case "approved":
      return "success";
    case "open":
    case "assigned":
    case "issued":
    case "scheduled":
      return "info";
    case "in_progress":
    case "preventive":
      return "teal";
    case "awaiting_parts":
    case "under_repair":
    case "high":
    case "due":
    case "pending":
      return "warning";
    case "urgent":
    case "fail":
    case "overdue":
    case "void":
    case "terminated":
    case "decommissioned":
      return "danger";
    default:
      return "neutral";
  }
}
