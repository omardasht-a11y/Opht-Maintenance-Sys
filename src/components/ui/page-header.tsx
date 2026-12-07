import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TranslatedText } from "@/components/ui/translated-text";

export function PageHeader({
  title,
  description,
  subtitle,
  badge,
  backHref,
  backLabel,
  actions,
}: {
  title: string;
  description?: string;
  subtitle?: string;
  badge?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
}) {
  const sub = description ?? subtitle;
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-slate-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {backHref && (
          <Link
            href={backHref}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0F766E]"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <TranslatedText text={backLabel ?? "Back"} />
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            <TranslatedText text={title} />
          </h1>
          {badge}
        </div>
        {sub && (
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            <TranslatedText text={sub} />
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {actions}
        </div>
      )}
    </div>
  );
}
