import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";

export function FormPageShell({
  backHref,
  backLabel,
  title,
  subtitle,
  maxWidth = "max-w-2xl",
  children,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  subtitle?: string;
  maxWidth?: "max-w-2xl" | "max-w-3xl" | "max-w-4xl" | "max-w-5xl";
  children: React.ReactNode;
}) {
  return (
    <div className={`mx-auto w-full ${maxWidth} space-y-6`}>
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {backLabel}
        </Link>
        <div className="mt-2">
          <PageHeader title={title} subtitle={subtitle} />
        </div>
      </div>

      <Card className="p-6 sm:p-8 [&>form]:max-w-none">{children}</Card>
    </div>
  );
}
