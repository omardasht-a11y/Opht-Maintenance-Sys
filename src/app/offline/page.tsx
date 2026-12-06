import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";
import { buttonClass } from "@/lib/form-state";

export const metadata: Metadata = { title: "Offline — Opht Maintenance Pro" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
          <WifiOff className="h-6 w-6" />
        </div>
        <div className="mb-3 flex items-center justify-center gap-2">
          <BrandMark className="h-6 w-6" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Offline Mode
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          No internet connection
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Any field entries you submitted while offline (status changes, notes,
          time logs, parts used, or PM checklists) are safely queued on this
          device and will sync automatically when connectivity returns.
        </p>
        <div className="mt-6">
          <Link href="/work-orders" className={buttonClass}>
            Retry connection
          </Link>
        </div>
      </div>
    </main>
  );
}
