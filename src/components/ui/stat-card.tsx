import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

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
  tone?: "default" | "teal" | "warn" | "danger";
}) {
  const accentBar =
    tone === "danger"
      ? "before:bg-rose-600"
      : tone === "warn"
        ? "before:bg-amber-500"
        : tone === "teal"
          ? "before:bg-[#0F766E]"
          : "before:bg-[#0B2545]";

  const iconBg =
    tone === "danger"
      ? "bg-rose-50 text-rose-700"
      : tone === "warn"
        ? "bg-amber-50 text-amber-700"
        : tone === "teal"
          ? "bg-teal-50 text-[#0F766E]"
          : "bg-slate-100 text-[#0B2545]";

  const content = (
    <div
      className={`group relative overflow-hidden rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs transition before:absolute before:inset-x-0 before:top-0 before:h-[2px] ${accentBar} ${
        href ? "hover:border-slate-300 hover:shadow-sm" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon && (
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
          {value}
        </span>
        {href && (
          <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0F766E]" />
        )}
      </div>
      {sublabel && (
        <p className="mt-1.5 text-xs text-slate-500">{sublabel}</p>
      )}
    </div>
  );

  return href ? (
    <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-xl">
      {content}
    </Link>
  ) : (
    content
  );
}
