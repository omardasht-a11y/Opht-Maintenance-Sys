import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export type StatCardTone =
  | "default"
  | "teal"
  | "info"
  | "indigo"
  | "emerald"
  | "warn"
  | "danger";

const TONE_STYLES: Record<
  StatCardTone,
  { bar: string; icon: string; hoverBorder: string }
> = {
  default: {
    bar: "before:bg-[#0B2545]",
    icon: "bg-slate-100 text-[#0B2545] ring-1 ring-slate-200/80",
    hoverBorder: "hover:border-slate-400/70",
  },
  teal: {
    bar: "before:bg-[#0F766E]",
    icon: "bg-teal-50 text-[#0F766E] ring-1 ring-teal-200/80",
    hoverBorder: "hover:border-teal-400/70",
  },
  info: {
    bar: "before:bg-sky-600",
    icon: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80",
    hoverBorder: "hover:border-sky-400/70",
  },
  indigo: {
    bar: "before:bg-indigo-600",
    icon: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80",
    hoverBorder: "hover:border-indigo-400/70",
  },
  emerald: {
    bar: "before:bg-emerald-600",
    icon: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80",
    hoverBorder: "hover:border-emerald-400/70",
  },
  warn: {
    bar: "before:bg-amber-500",
    icon: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/90",
    hoverBorder: "hover:border-amber-400/80",
  },
  danger: {
    bar: "before:bg-rose-600",
    icon: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/90",
    hoverBorder: "hover:border-rose-400/80",
  },
};

export function StatCard({
  label,
  value,
  sublabel,
  href,
  icon,
  tone = "default",
}: {
  label: string;
  value: number | string;
  sublabel?: string;
  href?: string;
  icon?: React.ReactNode;
  tone?: StatCardTone;
}) {
  const styles = TONE_STYLES[tone];

  const content = (
    <div
      className={`group relative overflow-hidden rounded-xl border border-slate-300/75 bg-white p-5 shadow-[0_1px_3px_rgba(11,37,69,0.06),0_1px_2px_rgba(11,37,69,0.04)] transition before:absolute before:inset-x-0 before:top-0 before:h-[3px] dark:border-slate-800 dark:bg-[#0F1B2D] ${styles.bar} ${
        href
          ? `hover:-translate-y-0.5 hover:shadow-md ${styles.hoverBorder}`
          : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-slate-600">{label}</span>
        {icon && (
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${styles.icon}`}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="font-mono text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
          {value}
        </span>
        {href && (
          <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0F766E]" />
        )}
      </div>
      {sublabel && (
        <p className="mt-1.5 text-xs text-slate-600">{sublabel}</p>
      )}
    </div>
  );

  return href ? (
    <Link
      href={href}
      className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
    >
      {content}
    </Link>
  ) : (
    content
  );
}
