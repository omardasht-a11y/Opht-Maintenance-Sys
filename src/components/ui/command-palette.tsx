"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  LifeBuoy,
  Microscope,
  Receipt,
  Search,
  Wrench,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/client";
import type { SearchResultItem } from "@/app/api/search/route";

const KIND_META: Record<
  SearchResultItem["kind"],
  { en: string; ar: string; icon: typeof Microscope }
> = {
  device: { en: "Device", ar: "جهاز", icon: Microscope },
  work_order: { en: "Work order", ar: "أمر عمل", icon: Wrench },
  ticket: { en: "Ticket", ar: "تذكرة", icon: LifeBuoy },
  client: { en: "Client", ar: "عميل", icon: Building2 },
  invoice: { en: "Invoice", ar: "فاتورة", icon: Receipt },
};

export function CommandPalette() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery("");
      setResults([]);
      setActiveIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: ctrl.signal },
        );
        if (res.ok) {
          const data = (await res.json()) as { results: SearchResultItem[] };
          setResults(data.results);
          setActiveIdx(0);
        }
      } catch {
        // aborted or offline
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, open]);

  function navigateTo(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 text-xs text-slate-500 transition hover:border-teal-500/60 hover:text-slate-800 dark:border-slate-700 dark:bg-[#0B1526] dark:text-slate-400 dark:hover:border-teal-500/60 dark:hover:text-slate-200"
        title={isAr ? "بحث سريع (Ctrl+K)" : "Quick search (Ctrl+K)"}
      >
        <Search className="h-3.5 w-3.5 text-[#0F766E]" />
        <span className="hidden sm:inline">
          {isAr ? "بحث سريع..." : "Quick search..."}
        </span>
        <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:inline dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          Ctrl+K
        </kbd>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-950/60 p-4 pt-[12vh] backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0D1A2D]"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <Search className="h-4 w-4 shrink-0 text-[#0F766E]" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" && results.length > 0) {
                    e.preventDefault();
                    setActiveIdx((i) => (i + 1) % results.length);
                  } else if (e.key === "ArrowUp" && results.length > 0) {
                    e.preventDefault();
                    setActiveIdx(
                      (i) => (i - 1 + results.length) % results.length,
                    );
                  } else if (e.key === "Enter" && results[activeIdx]) {
                    e.preventDefault();
                    navigateTo(results[activeIdx].href);
                  }
                }}
                placeholder={
                  isAr
                    ? "ابحث بالرقم التسلسلي، رمز الأصل، رقم أمر العمل، التذكرة، العميل أو الفاتورة..."
                    : "Search serial #, asset tag, work order, ticket, client, or invoice..."
                }
                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label={isAr ? "إغلاق" : "Close"}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {query.trim().length < 2 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {isAr
                    ? "اكتب حرفين على الأقل للبحث الفوري في الأجهزة وأوامر العمل والتذاكر والعملاء والفواتير."
                    : "Type at least 2 characters to search across devices, work orders, tickets, clients, and invoices."}
                </p>
              ) : loading ? (
                <p className="px-3 py-6 text-center text-xs text-slate-500">
                  {isAr ? "جارٍ البحث..." : "Searching..."}
                </p>
              ) : results.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-500">
                  {isAr ? "لا توجد نتائج مطابقة." : "No matching records found."}
                </p>
              ) : (
                <ul className="space-y-1">
                  {results.map((item, idx) => {
                    const meta = KIND_META[item.kind];
                    const Icon = meta.icon;
                    const isActive = idx === activeIdx;
                    return (
                      <li key={`${item.kind}-${item.id}`}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => navigateTo(item.href)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition ${
                            isActive
                              ? "bg-teal-500/15 text-[#0F766E] dark:text-teal-300"
                              : "text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-[#0F766E]" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {item.title}
                            </p>
                            {item.subtitle && (
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                            {isAr ? meta.ar : meta.en}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
